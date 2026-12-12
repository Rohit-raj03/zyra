import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import WorkspaceFileModel from "../models/workspaceFile.model.js";
import FileVersionModel from "../models/fileVersion.model.js";
import FileActivityModel from "../models/fileActivity.model.js";
import UserModel from "../models/user.model.js";
import config from "../config/config.js";
import { uploadFileStream, getSignedMediaUrl, safeCleanupFile } from "../services/imagekit.service.js";
import {
  resolveEffectivePermissions,
  sanitizePermissionsPayload,
  validateShareTargets,
  toIdString,
} from "../services/filePermission.service.js";
import {
  buildFilePreviewPayload,
  verifyPreviewToken,
} from "../services/filePreview.service.js";
import { sanitizeSvgContent } from "../services/fileValidation.service.js";
import { resolveStorageFolderPath, formatBytes } from "../services/fileStorage.service.js";
import { recordFileActivity } from "../services/fileActivity.service.js";
import { serializeWorkspaceFile } from "../utils/fileSerializer.util.js";
import { cleanupTempFiles } from "../middlewares/upload.middleware.js";

/**
 * Fetches an upstream URL using an explicit header timeout that clears once headers arrive.
 */
const fetchWithHeaderTimeout = async (url, { headers = {}, timeoutMs = 30000 } = {}) => {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException("Upstream response timed out", "TimeoutError"));
  }, timeoutMs);
  if (typeof timer.unref === "function") timer.unref();

  try {
    const response = await fetch(url, { headers, signal: controller.signal });
    clearTimeout(timer);
    return { response, controller };
  } catch (error) {
    clearTimeout(timer);
    throw error;
  }
};

/**
 * Safely pipes a Fetch ReadableStream to an Express response via stream pipeline so
 * late upstream errors or client disconnects never trigger uncaughtException.
 */
const streamUpstreamBodyToResponse = async ({ upstream, req, res, controller }) => {
  if (!upstream?.body) {
    const buf = Buffer.from(await upstream.arrayBuffer());
    return res.send(buf);
  }

  const nodeStream = Readable.fromWeb(upstream.body);
  // Ensure late stream/abort errors cannot emit an unhandled 'error' event
  nodeStream.on("error", () => {});

  let completed = false;
  const handleClientClose = () => {
    if (!completed && !res.writableEnded) {
      controller.abort();
      if (!nodeStream.destroyed) {
        nodeStream.destroy();
      }
    }
  };

  req.on("aborted", handleClientClose);
  res.on("close", handleClientClose);

  try {
    await pipeline(nodeStream, res);
    completed = true;
  } catch (err) {
    if (
      err?.name === "AbortError" ||
      err?.code === "ERR_STREAM_PREMATURE_CLOSE" ||
      res.destroyed ||
      req.destroyed
    ) {
      return;
    }
    throw err;
  } finally {
    req.off("aborted", handleClientClose);
    res.off("close", handleClientClose);
  }
};

/**
 * Authenticates either via Bearer JWT (req.user from protect or header) OR short-lived signed ptoken query parameter
 * used by browser native <video>, <iframe>, <img>, and direct download requests.
 */
const resolveStreamingCaller = async (req, fileId) => {
  if (req.user) {
    return { user: req.user };
  }

  let token = null;
  if (req.headers.authorization?.startsWith("Bearer ")) {
    token = req.headers.authorization.split(" ")[1];
  } else if (req.cookies?.accessToken) {
    token = req.cookies.accessToken;
  }

  if (token) {
    try {
      const secret = config.ACCESS_TOKEN_SECRET || process.env.ACCESS_TOKEN_SECRET;
      const decoded = jwt.verify(token, secret, { algorithms: ["HS256"] });
      const uid = decoded.userId || decoded.id;
      const user = await UserModel.findById(uid).select("-password -refreshToken");
      if (user && user.isActive && user.approvalStatus === "approved") {
        const tokenVersion = decoded.tokenVersion ?? 0;
        const currentVersion = user.tokenVersion || 0;
        if (tokenVersion !== currentVersion) {
          return {
            errorStatus: 401,
            errorMessage:
              "Session invalidated due to password change. Please log in again.",
          };
        }
        return { user };
      }
    } catch {
      // Fallback to ptoken check below
    }
  }

  const ptoken = req.query?.ptoken;
  if (ptoken) {
    const check = verifyPreviewToken(ptoken, fileId);
    if (!check.valid) {
      return { errorStatus: 401, errorMessage: check.reason };
    }
    const user = await UserModel.findById(check.userId).select("-password -refreshToken");
    if (!user || !user.isActive || user.approvalStatus !== "approved") {
      return { errorStatus: 401, errorMessage: "User session no longer active" };
    }
    return { user, tokenPurpose: check.purpose };
  }

  return { errorStatus: 401, errorMessage: "Authentication required" };
};

/**
 * @desc    Generate safe structured preview payload for a file
 * @route   GET /api/files/:id/preview
 * @access  Private
 */
export const previewWorkspaceFile = async (req, res) => {
  try {
    const { id } = req.params;
    const { version } = req.query || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }

    const fileDoc = await WorkspaceFileModel.findById(id).populate(
      "project",
      "name owner manager members"
    );
    if (!fileDoc || fileDoc.isDeleted) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: fileDoc.project,
      resource: fileDoc,
    });
    if (!permRes.allowed || !permRes.permissions?.canView) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to preview this file",
      });
    }

    let versionDoc = null;
    if (version !== undefined && version !== "") {
      const vNum = Number(version);
      versionDoc = await FileVersionModel.findOne({
        file: fileDoc._id,
        versionNumber: vNum,
      }).lean();
      if (!versionDoc) {
        return res.status(404).json({ success: false, message: `Version v${vNum} not found` });
      }
    }

    const preview = await buildFilePreviewPayload({
      file: fileDoc,
      user: req.user,
      canDownload: Boolean(permRes.permissions.canDownload),
      versionDoc,
    });

    // Update recent access activity timestamp non-blockingly
    WorkspaceFileModel.updateOne(
      { _id: fileDoc._id },
      { $set: { lastAccessedAt: new Date(), lastAccessedBy: req.user._id } }
    ).catch(() => {});

    await recordFileActivity({
      project: fileDoc.project,
      resourceType: "file",
      file: fileDoc,
      folder: fileDoc.folderId,
      resourceName: fileDoc.name,
      actor: req.user,
      action: "FILE_PREVIEWED",
      details: `Previewed "${fileDoc.name}"${versionDoc ? ` (v${versionDoc.versionNumber})` : ""}`,
      metadata: { mode: preview.mode },
    });

    return res.status(200).json({
      success: true,
      preview,
      permissions: permRes.permissions,
    });
  } catch (error) {
    console.error("previewWorkspaceFile error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to generate file preview",
    });
  }
};

/**
 * @desc    Authorized streaming proxy with Range support (Video/PDF/Image/Sanitized SVG)
 * @route   GET /api/files/:id/stream
 * @access  Private (Bearer JWT or short-lived signed ptoken)
 */
export const streamWorkspaceFile = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }

    const auth = await resolveStreamingCaller(req, id);
    if (auth.errorStatus) {
      return res.status(auth.errorStatus).json({ success: false, message: auth.errorMessage });
    }

    const fileDoc = await WorkspaceFileModel.findById(id)
      .populate("project", "name owner manager members")
      .lean();
    if (!fileDoc || fileDoc.isDeleted) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: auth.user,
      project: fileDoc.project,
      resource: fileDoc,
    });
    if (!permRes.allowed || !permRes.permissions?.canView) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    let target = fileDoc;
    if (req.query?.version) {
      const vDoc = await FileVersionModel.findOne({
        file: fileDoc._id,
        versionNumber: Number(req.query.version),
      }).lean();
      if (!vDoc) {
        return res.status(404).json({ success: false, message: "Requested version not found" });
      }
      target = vDoc;
    }

    // Security headers for inline preview streaming across Frontend/Backend origins
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=120");

    // Sanitize SVG before streaming inline
    if (target.extension === "svg" || target.mimeType === "image/svg+xml") {
      const signedUrl = getSignedMediaUrl(target.url, { expiresInSeconds: 120 });
      const controller = new AbortController();
      const svgTimer = setTimeout(() => {
        controller.abort(new DOMException("SVG fetch timed out", "TimeoutError"));
      }, 15000);
      if (typeof svgTimer.unref === "function") svgTimer.unref();
      let rawSvg = "";
      try {
        const upstream = await fetch(signedUrl, { signal: controller.signal });
        if (!upstream.ok) {
          await upstream.body?.cancel?.().catch(() => {});
          return res.status(502).json({ success: false, message: "Failed to fetch SVG asset" });
        }
        rawSvg = await upstream.text();
      } finally {
        clearTimeout(svgTimer);
      }
      const safeSvg = sanitizeSvgContent(rawSvg);
      res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
      res.setHeader("Content-Security-Policy", "sandbox; default-src 'none'; style-src 'unsafe-inline'");
      res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(target.name)}"`);
      return res.status(200).send(safeSvg);
    }

    const signedUrl = getSignedMediaUrl(target.url, { expiresInSeconds: 300 });
    const upstreamHeaders = {};
    if (req.headers.range) {
      upstreamHeaders.Range = req.headers.range;
    }

    const { response: upstream, controller } = await fetchWithHeaderTimeout(signedUrl, {
      headers: upstreamHeaders,
      timeoutMs: 30000,
    });

    if (!upstream.ok && upstream.status !== 206) {
      await upstream.body?.cancel?.().catch(() => {});
      return res.status(502).json({ success: false, message: "Failed to stream file from storage" });
    }

    res.status(upstream.status);
    const contentType = target.mimeType || upstream.headers.get("content-type") || "application/octet-stream";
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(target.name)}"`);
    if (upstream.headers.get("accept-ranges")) {
      res.setHeader("Accept-Ranges", upstream.headers.get("accept-ranges"));
    } else {
      res.setHeader("Accept-Ranges", "bytes");
    }
    if (upstream.headers.get("content-length")) {
      res.setHeader("Content-Length", upstream.headers.get("content-length"));
    }
    if (upstream.headers.get("content-range")) {
      res.setHeader("Content-Range", upstream.headers.get("content-range"));
    }
    // Enforce sandbox CSP if serving anything text-like inline
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'");

    return await streamUpstreamBodyToResponse({ upstream, req, res, controller });
  } catch (error) {
    console.error("streamWorkspaceFile error:", error.message);
    if (!res.headersSent) {
      const status = error?.name === "TimeoutError" ? 504 : 500;
      return res.status(status).json({
        success: false,
        message: status === 504 ? "Storage stream timed out" : "Error streaming file",
      });
    }
    if (!res.destroyed) res.destroy();
  }
};

/**
 * @desc    Authorized download endpoint (enforces canDownload permission!)
 * @route   GET /api/files/:id/download
 * @access  Private (Bearer JWT or short-lived signed ptoken)
 */
export const downloadWorkspaceFile = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }

    const auth = await resolveStreamingCaller(req, id);
    if (auth.errorStatus) {
      return res.status(auth.errorStatus).json({ success: false, message: auth.errorMessage });
    }

    const fileDoc = await WorkspaceFileModel.findById(id)
      .populate("project", "name owner manager members")
      .lean();
    if (!fileDoc || fileDoc.isDeleted) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: auth.user,
      project: fileDoc.project,
      resource: fileDoc,
    });
    if (!permRes.allowed || !permRes.permissions?.canDownload) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to download this file",
      });
    }

    let target = fileDoc;
    if (req.query?.version) {
      const vDoc = await FileVersionModel.findOne({
        file: fileDoc._id,
        versionNumber: Number(req.query.version),
      }).lean();
      if (!vDoc) {
        return res.status(404).json({ success: false, message: "Requested version not found" });
      }
      target = vDoc;
    }

    const signedUrl = getSignedMediaUrl(target.url, { expiresInSeconds: 180 });
    const { response: upstream, controller } = await fetchWithHeaderTimeout(signedUrl, {
      timeoutMs: 30000,
    });
    if (!upstream.ok) {
      await upstream.body?.cancel?.().catch(() => {});
      return res.status(502).json({ success: false, message: "Failed to retrieve file for download" });
    }

    await Promise.all([
      WorkspaceFileModel.updateOne(
        { _id: fileDoc._id },
        { $set: { lastAccessedAt: new Date(), lastAccessedBy: auth.user._id } }
      ),
      recordFileActivity({
        project: fileDoc.project,
        resourceType: "file",
        file: fileDoc,
        folder: fileDoc.folderId,
        resourceName: target.name || fileDoc.name,
        actor: auth.user,
        action: "FILE_DOWNLOADED",
        details: `Downloaded "${target.name || fileDoc.name}"`,
      }),
    ]);

    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Type", target.mimeType || "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(target.name || fileDoc.name)}"`
    );
    if (upstream.headers.get("content-length")) {
      res.setHeader("Content-Length", upstream.headers.get("content-length"));
    }

    return await streamUpstreamBodyToResponse({ upstream, req, res, controller });
  } catch (error) {
    console.error("downloadWorkspaceFile error:", error.message);
    if (!res.headersSent) {
      const status = error?.name === "TimeoutError" ? 504 : 500;
      return res.status(status).json({
        success: false,
        message: status === 504 ? "Storage download timed out" : "Error downloading file",
      });
    }
    if (!res.destroyed) res.destroy();
  }
};

/**
 * @desc    List version history for a file
 * @route   GET /api/files/:id/versions
 * @access  Private
 */
export const getFileVersions = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }

    const fileDoc = await WorkspaceFileModel.findById(id)
      .populate("project", "name owner manager members")
      .lean();
    if (!fileDoc) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: fileDoc.project,
      resource: fileDoc,
    });
    if (!permRes.allowed) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    const versions = await FileVersionModel.find({ file: fileDoc._id })
      .populate("uploadedBy", "name email avatar jobTitle")
      .sort({ versionNumber: -1 })
      .lean();

    const formatted = versions.map((v) => ({
      id: v._id.toString(),
      versionNumber: v.versionNumber,
      name: v.name,
      mimeType: v.mimeType,
      extension: v.extension,
      sizeBytes: v.sizeBytes,
      size: formatBytes(v.sizeBytes),
      isCurrent: Boolean(v.isCurrent),
      changeNote: v.changeNote || "",
      restoredFromVersion: v.restoredFromVersion || null,
      uploadedBy: v.uploadedBy,
      createdAt: v.createdAt,
    }));

    return res.status(200).json({
      success: true,
      versions: formatted,
      data: formatted,
    });
  } catch (error) {
    console.error("getFileVersions error:", error.message);
    return res.status(500).json({ success: false, message: "Server error loading file versions" });
  }
};

/**
 * @desc    Upload a new version of an existing file (preserves all older versions!)
 * @route   POST /api/files/:id/versions
 * @access  Private
 */
export const uploadNewFileVersion = async (req, res) => {
  const files = req.uploadedWorkspaceFiles || [];
  let uploadedIkId = "";

  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }

    const uploadedFile = files[0];
    if (!uploadedFile) {
      return res.status(400).json({ success: false, message: "Please select a file for the new version" });
    }

    const fileDoc = await WorkspaceFileModel.findById(id).populate(
      "project",
      "name owner manager members"
    );
    if (!fileDoc || fileDoc.isDeleted) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: fileDoc.project,
      resource: fileDoc,
    });
    if (!permRes.allowed || !permRes.permissions?.canEdit) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to update this file",
      });
    }

    const ikFolder = resolveStorageFolderPath(fileDoc.project?._id, fileDoc.uploadedBy);
    const storageResult = await uploadFileStream({
      filePath: uploadedFile.path || null,
      buffer: uploadedFile.path ? null : uploadedFile.buffer,
      originalName: uploadedFile.safeOriginalName || uploadedFile.originalname,
      folder: ikFolder,
      tags: ["workspace", "version", fileDoc._id.toString()],
    });
    uploadedIkId = storageResult.fileId;

    const nextVersionNumber = Number(fileDoc.versionCount || fileDoc.currentVersion || 1) + 1;
    const changeNote = String(req.body?.changeNote || "").trim().slice(0, 500);

    await FileVersionModel.updateMany(
      { file: fileDoc._id, isCurrent: true },
      { $set: { isCurrent: false } }
    );

    const verDoc = await FileVersionModel.create({
      file: fileDoc._id,
      project: fileDoc.project?._id || null,
      versionNumber: nextVersionNumber,
      name: uploadedFile.safeOriginalName || uploadedFile.originalname,
      originalName: uploadedFile.safeOriginalName || uploadedFile.originalname,
      mimeType: uploadedFile.verifiedMimeType || uploadedFile.mimetype,
      extension: uploadedFile.fileExtension || fileDoc.extension,
      sizeBytes: Number(uploadedFile.size || storageResult.size || 0),
      storageProvider: "imagekit",
      storageFileId: storageResult.fileId,
      storagePath: storageResult.filePath || "",
      url: storageResult.url,
      thumbnailUrl:
        storageResult.thumbnailUrl ||
        (uploadedFile.fileCategory === "image" ? storageResult.url : ""),
      uploadedBy: req.user._id,
      changeNote: changeNote || `Uploaded version ${nextVersionNumber}`,
      isCurrent: true,
    });

    fileDoc.name = verDoc.name;
    fileDoc.originalName = verDoc.originalName;
    fileDoc.mimeType = verDoc.mimeType;
    fileDoc.extension = verDoc.extension;
    fileDoc.fileType = uploadedFile.fileCategory || fileDoc.fileType;
    fileDoc.sizeBytes = verDoc.sizeBytes;
    fileDoc.storageFileId = verDoc.storageFileId;
    fileDoc.fileId = verDoc.storageFileId;
    fileDoc.storagePath = verDoc.storagePath;
    fileDoc.url = verDoc.url;
    fileDoc.thumbnailUrl = verDoc.thumbnailUrl;
    fileDoc.currentVersion = nextVersionNumber;
    fileDoc.versionCount = nextVersionNumber;
    fileDoc.updatedBy = req.user._id;
    fileDoc.lastModifiedAt = new Date();
    await fileDoc.save();

    await recordFileActivity({
      project: fileDoc.project,
      resourceType: "file",
      file: fileDoc,
      folder: fileDoc.folderId,
      resourceName: fileDoc.name,
      actor: req.user,
      action: "FILE_VERSION_UPLOADED",
      details: `Uploaded version v${nextVersionNumber}${changeNote ? `: ${changeNote}` : ""}`,
      metadata: { versionNumber: nextVersionNumber, sizeBytes: verDoc.sizeBytes },
    });

    const serialized = serializeWorkspaceFile(fileDoc, req.user._id, permRes.permissions);

    return res.status(201).json({
      success: true,
      message: `Version v${nextVersionNumber} uploaded successfully`,
      file: serialized,
      version: {
        id: verDoc._id.toString(),
        versionNumber: verDoc.versionNumber,
        size: formatBytes(verDoc.sizeBytes),
        isCurrent: true,
        changeNote: verDoc.changeNote,
        createdAt: verDoc.createdAt,
      },
    });
  } catch (error) {
    if (uploadedIkId) {
      await safeCleanupFile(uploadedIkId);
    }
    console.error("uploadNewFileVersion error:", error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to upload new file version",
    });
  } finally {
    await cleanupTempFiles(files);
  }
};

/**
 * @desc    Restore an older version of a file (appends new head version preserving history)
 * @route   POST /api/files/:id/versions/:versionId/restore
 * @access  Private
 */
export const restoreFileVersion = async (req, res) => {
  try {
    const { id, versionId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(versionId)) {
      return res.status(400).json({ success: false, message: "Invalid file or version ID format" });
    }

    const fileDoc = await WorkspaceFileModel.findById(id).populate(
      "project",
      "name owner manager members"
    );
    if (!fileDoc || fileDoc.isDeleted) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: fileDoc.project,
      resource: fileDoc,
    });
    if (!permRes.allowed || (!permRes.permissions?.canEdit && !permRes.permissions?.canRestore)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to restore older versions of this file",
      });
    }

    const targetVersion = await FileVersionModel.findOne({
      _id: versionId,
      file: fileDoc._id,
    }).lean();
    if (!targetVersion) {
      return res.status(404).json({ success: false, message: "Target version not found" });
    }

    const nextVersionNumber = Number(fileDoc.versionCount || fileDoc.currentVersion || 1) + 1;

    await FileVersionModel.updateMany(
      { file: fileDoc._id, isCurrent: true },
      { $set: { isCurrent: false } }
    );

    const restoredVersionDoc = await FileVersionModel.create({
      file: fileDoc._id,
      project: fileDoc.project?._id || null,
      versionNumber: nextVersionNumber,
      name: targetVersion.name,
      originalName: targetVersion.originalName,
      mimeType: targetVersion.mimeType,
      extension: targetVersion.extension,
      sizeBytes: targetVersion.sizeBytes,
      storageProvider: targetVersion.storageProvider || "imagekit",
      storageFileId: targetVersion.storageFileId,
      storagePath: targetVersion.storagePath,
      url: targetVersion.url,
      thumbnailUrl: targetVersion.thumbnailUrl,
      checksumSha256: targetVersion.checksumSha256,
      uploadedBy: req.user._id,
      changeNote: `Restored from version v${targetVersion.versionNumber}`,
      restoredFromVersion: targetVersion.versionNumber,
      isCurrent: true,
    });

    fileDoc.name = targetVersion.name;
    fileDoc.originalName = targetVersion.originalName;
    fileDoc.mimeType = targetVersion.mimeType;
    fileDoc.extension = targetVersion.extension;
    fileDoc.sizeBytes = targetVersion.sizeBytes;
    fileDoc.storageFileId = targetVersion.storageFileId;
    fileDoc.fileId = targetVersion.storageFileId;
    fileDoc.storagePath = targetVersion.storagePath;
    fileDoc.url = targetVersion.url;
    fileDoc.thumbnailUrl = targetVersion.thumbnailUrl;
    fileDoc.checksumSha256 = targetVersion.checksumSha256;
    fileDoc.currentVersion = nextVersionNumber;
    fileDoc.versionCount = nextVersionNumber;
    fileDoc.updatedBy = req.user._id;
    fileDoc.lastModifiedAt = new Date();
    await fileDoc.save();

    await recordFileActivity({
      project: fileDoc.project,
      resourceType: "file",
      file: fileDoc,
      folder: fileDoc.folderId,
      resourceName: fileDoc.name,
      actor: req.user,
      action: "FILE_VERSION_RESTORED",
      details: `Restored version v${targetVersion.versionNumber} as v${nextVersionNumber}`,
      metadata: {
        restoredFromVersion: targetVersion.versionNumber,
        newVersionNumber: nextVersionNumber,
      },
    });

    const serialized = serializeWorkspaceFile(fileDoc, req.user._id, permRes.permissions);

    return res.status(200).json({
      success: true,
      message: `Restored version v${targetVersion.versionNumber} as v${nextVersionNumber}`,
      file: serialized,
      restoredVersion: restoredVersionDoc,
    });
  } catch (error) {
    console.error("restoreFileVersion error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error restoring file version",
    });
  }
};

/**
 * @desc    Get file permissions & sharing configuration
 * @route   GET /api/files/:id/permissions
 * @access  Private
 */
export const getFilePermissions = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }

    const fileDoc = await WorkspaceFileModel.findById(id)
      .populate("project", "name owner manager members")
      .populate("sharedWith.user", "name email avatar jobTitle")
      .lean();
    if (!fileDoc) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: fileDoc.project,
      resource: fileDoc,
    });
    if (!permRes.allowed) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    return res.status(200).json({
      success: true,
      visibility: fileDoc.visibility,
      inheritParentPermissions: fileDoc.inheritParentPermissions !== false,
      roleOverrides: fileDoc.roleOverrides || [],
      sharedWith: fileDoc.sharedWith || [],
      effectivePermissions: permRes.permissions,
    });
  } catch (error) {
    console.error("getFilePermissions error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error loading file permissions",
    });
  }
};

/**
 * @desc    Update file permissions & sharing
 * @route   PATCH /api/files/:id/permissions
 * @access  Private
 */
export const updateFilePermissions = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }

    const fileDoc = await WorkspaceFileModel.findById(id).populate(
      "project",
      "name owner manager members"
    );
    if (!fileDoc || fileDoc.isDeleted) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: fileDoc.project,
      resource: fileDoc,
    });
    if (!permRes.allowed || (!permRes.permissions?.canManagePermissions && !permRes.permissions?.canShare)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to share or change permissions on this file",
      });
    }

    const { visibility, inheritParentPermissions, roleOverrides, sharedWith } = req.body || {};

    if (visibility !== undefined) {
      if (!["project_members", "restricted", "private"].includes(visibility)) {
        return res.status(400).json({ success: false, message: "Invalid visibility setting" });
      }
      if (!fileDoc.project && visibility === "project_members") {
        return res.status(400).json({
          success: false,
          message: "Personal files cannot use project_members visibility",
        });
      }
      fileDoc.visibility = visibility;
    }

    if (typeof inheritParentPermissions === "boolean") {
      fileDoc.inheritParentPermissions = inheritParentPermissions;
    }

    if (Array.isArray(roleOverrides)) {
      if (!permRes.permissions?.canManagePermissions) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to modify role permission overrides",
        });
      }
      const validRoles = new Set(["Owner", "Admin", "Member", "Viewer"]);
      fileDoc.roleOverrides = roleOverrides
        .filter((r) => r && validRoles.has(r.projectRole) && r.projectRole !== "Owner")
        .map((r) => ({
          projectRole: r.projectRole,
          permissions: sanitizePermissionsPayload(r.permissions),
        }));
    }

    if (Array.isArray(sharedWith)) {
      const targetIds = sharedWith
        .map((s) => toIdString(s?.user || s?.userId))
        .filter((uid) => mongoose.Types.ObjectId.isValid(uid));

      if (fileDoc.project) {
        const validation = validateShareTargets(targetIds, fileDoc.project);
        if (!validation.valid) {
          return res.status(400).json({
            success: false,
            message: "Project files can only be shared with eligible members of that project",
          });
        }
      }

      fileDoc.sharedWith = sharedWith
        .filter((s) => mongoose.Types.ObjectId.isValid(toIdString(s?.user || s?.userId)))
        .map((s) => ({
          user: toIdString(s.user || s.userId),
          permissions: {
            canView: true,
            ...sanitizePermissionsPayload(s.permissions),
          },
          addedBy: req.user._id,
          addedAt: new Date(),
        }));
    }

    fileDoc.updatedBy = req.user._id;
    await fileDoc.save();

    await recordFileActivity({
      project: fileDoc.project,
      resourceType: "file",
      file: fileDoc,
      folder: fileDoc.folderId,
      resourceName: fileDoc.name,
      actor: req.user,
      action: "PERMISSIONS_CHANGED",
      details: `Updated permissions/sharing for "${fileDoc.name}"`,
    });

    const populated = await WorkspaceFileModel.findById(fileDoc._id)
      .populate("sharedWith.user", "name email avatar jobTitle")
      .lean();

    return res.status(200).json({
      success: true,
      message: "File permissions updated",
      visibility: populated.visibility,
      inheritParentPermissions: populated.inheritParentPermissions,
      roleOverrides: populated.roleOverrides,
      sharedWith: populated.sharedWith,
    });
  } catch (error) {
    console.error("updateFilePermissions error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Server error updating file permissions",
    });
  }
};

/**
 * @desc    Get activity log for a single file
 * @route   GET /api/files/:id/activity
 * @access  Private
 */
export const getFileActivity = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID format" });
    }

    const fileDoc = await WorkspaceFileModel.findById(id)
      .populate("project", "name owner manager members")
      .lean();
    if (!fileDoc) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const permRes = await resolveEffectivePermissions({
      user: req.user,
      project: fileDoc.project,
      resource: fileDoc,
    });
    if (!permRes.allowed) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    const activities = await FileActivityModel.find({ file: id })
      .populate("actor", "name email avatar")
      .sort({ timestamp: -1 })
      .limit(100)
      .lean();

    return res.status(200).json({
      success: true,
      activities,
      data: activities,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Server error loading file activity",
    });
  }
};

export default {
  previewWorkspaceFile,
  streamWorkspaceFile,
  downloadWorkspaceFile,
  getFileVersions,
  uploadNewFileVersion,
  restoreFileVersion,
  getFilePermissions,
  updateFilePermissions,
  getFileActivity,
};
