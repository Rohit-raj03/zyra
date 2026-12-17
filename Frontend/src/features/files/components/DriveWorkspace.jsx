import React, { useState, useEffect, useCallback, useRef, useMemo, Suspense } from "react";
import {
  Search,
  Upload,
  FolderPlus,
  ChevronRight,
  Home,
  ArrowUpDown,
  Activity,
  Trash2,
  RotateCcw,
  Star,
  X,
  UploadCloud,
  ChevronLeft,
  FolderKanban,
} from "lucide-react";
import { fileService } from "../services/file.service.js";
import { useFileUploader } from "../hooks/useFileUploader.js";
import {
  FILE_ACCEPT_STRING,
  FILE_TYPE_FILTERS,
  SORT_OPTIONS,
  getFileVisualMeta,
  triggerAuthorizedFileDownload,
} from "../utils/fileHelpers.js";
import { DriveSidebar } from "./DriveSidebar.jsx";
import {
  DriveGridView,
  DriveListView,
  DriveEmptyState,
  ProjectWorkspacesGrid,
} from "./FileAndFolderViews.jsx";
import { UploadManagerPanel } from "./UploadManagerPanel.jsx";
import { DuplicateFileModal } from "./DuplicateFileModal.jsx";
import { FolderFormModal } from "./FolderFormModal.jsx";
import { RenameResourceModal } from "./RenameResourceModal.jsx";
import { MoveResourceModal } from "./MoveResourceModal.jsx";
import { SharePermissionsModal } from "./SharePermissionsModal.jsx";
import { FileVersionsModal } from "./FileVersionsModal.jsx";
import { FileActivityModal } from "./FileActivityModal.jsx";
const FilePreviewModal = React.lazy(() => import("./FilePreviewModal.jsx"));
import { ConfirmationModal } from "../../../shared/components/ui/ConfirmationModal.jsx";
import { Button } from "../../../shared/components/ui/Button.jsx";
import { ViewToggle } from "../../../shared/components/ui/ViewToggle.jsx";
import { showToast } from "../../../shared/utils/toast.js";

const VIEW_TITLES = {
  "my-files": {
    title: "My Files",
    subtitle: "Your personal workspace documents and private folders",
  },
  projects: {
    title: "Project Documents",
    subtitle: "Shared document workspaces organized by ZYRA project",
  },
  shared: {
    title: "Shared with Me",
    subtitle: "Files and folders shared with you across your projects and team",
  },
  recent: {
    title: "Recent Files",
    subtitle: "Files you recently uploaded, modified, or previewed",
  },
  starred: {
    title: "Starred",
    subtitle: "Quick access to your starred files and folders",
  },
  trash: {
    title: "Trash",
    subtitle: "Soft-deleted items retained for 30 days before permanent removal",
  },
};

export const DriveWorkspace = ({
  initialView = "my-files",
  initialFolderId = null,
  fixedProjectId = null,
  fixedProjectName = "",
  embedded = false,
  onNavigateState,
}) => {
  const fileInputRef = useRef(null);

  const [view, setView] = useState(fixedProjectId ? "projects" : initialView);
  const [projectId, setProjectId] = useState(fixedProjectId || null);
  const [folderId, setFolderId] = useState(initialFolderId || null);
  const [displayMode, setDisplayMode] = useState("grid"); // 'grid' | 'list'

  // Query filters & sorting
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [sortBy, setSortBy] = useState("lastModifiedAt");
  const [sortDir, setSortDir] = useState("desc");
  const [page, setPage] = useState(1);

  // Data state
  const [loading, setLoading] = useState(true);
  const [files, setFiles] = useState([]);
  const [folders, setFolders] = useState([]);
  const [projects, setProjects] = useState([]);
  const [breadcrumbs, setBreadcrumbs] = useState([]);
  const [activeProject, setActiveProject] = useState(null);
  const [activeFolder, setActiveFolder] = useState(null);
  const [currentPermissions, setCurrentPermissions] = useState({
    canView: true,
    canUpload: true,
    canCreateFolder: true,
  });
  const [storage, setStorage] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });

  // Drag & Drop & Selection
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());

  // Modals state
  const [isNewFolderOpen, setIsNewFolderOpen] = useState(false);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [renameTarget, setRenameTarget] = useState(null);
  const [isRenaming, setIsRenaming] = useState(false);
  const [moveTarget, setMoveTarget] = useState(null);
  const [shareTarget, setShareTarget] = useState(null);
  const [versionsTarget, setVersionsTarget] = useState(null);
  const [activityTarget, setActivityTarget] = useState(null);
  const [isWorkspaceActivityOpen, setIsWorkspaceActivityOpen] = useState(false);
  const [previewTarget, setPreviewTarget] = useState(null);
  const [permanentDeleteTarget, setPermanentDeleteTarget] = useState(null);
  const [isDeletingPerm, setIsDeletingPerm] = useState(false);

  // Sync external fixedProjectId / initialView
  useEffect(() => {
    if (fixedProjectId) {
      setView("projects");
      setProjectId(fixedProjectId);
      setFolderId(null);
      setPage(1);
    }
  }, [fixedProjectId]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const fetchWorkspaceData = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        view,
        type: typeFilter,
        sortBy,
        sortDir,
        page,
        limit: 40,
        ...(projectId ? { projectId } : {}),
        ...(folderId ? { folderId } : {}),
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
      };

      const res = await fileService.getFiles(params);
      setFiles(Array.isArray(res?.files) ? res.files : []);
      setFolders(Array.isArray(res?.folders) ? res.folders : []);
      if (Array.isArray(res?.projects) && res.projects.length > 0) {
        setProjects(res.projects);
      } else if (!projectId && view === "projects") {
        setProjects(Array.isArray(res?.projects) ? res.projects : []);
      }
      setBreadcrumbs(Array.isArray(res?.breadcrumbs) ? res.breadcrumbs : []);
      setActiveProject(res?.activeProject || null);
      setActiveFolder(res?.activeFolder || null);
      setCurrentPermissions(
        res?.currentPermissions || {
          canView: true,
          canUpload: true,
          canCreateFolder: true,
        }
      );
      setStorage(res?.storage || null);
      setPagination(res?.pagination || { page: 1, totalPages: 1, total: 0 });
      setSelectedIds(new Set());
    } catch (err) {
      showToast.error(err, "Could not load workspace files");
    } finally {
      setLoading(false);
    }
  }, [view, projectId, folderId, debouncedSearch, typeFilter, sortBy, sortDir, page]);

  useEffect(() => {
    fetchWorkspaceData();
  }, [fetchWorkspaceData]);

  const uploader = useFileUploader({
    onUploadSuccess: () => {
      fetchWorkspaceData();
    },
    maxFileSizeBytes: storage?.maxUploadFileSizeBytes,
  });

  const navigateLocation = (nextView, nextProjectId = null, nextFolderId = null) => {
    setView(nextView);
    setProjectId(nextProjectId);
    setFolderId(nextFolderId);
    setPage(1);
    setSelectedIds(new Set());
    onNavigateState?.({ view: nextView, projectId: nextProjectId, folderId: nextFolderId });
  };

  const canUploadHere =
    view !== "trash" &&
    view !== "shared" &&
    view !== "recent" &&
    view !== "starred" &&
    !(view === "projects" && !projectId) &&
    currentPermissions?.canUpload !== false;

  const canCreateFolderHere =
    view !== "trash" &&
    view !== "shared" &&
    view !== "recent" &&
    view !== "starred" &&
    !(view === "projects" && !projectId) &&
    currentPermissions?.canCreateFolder !== false;

  const handleTriggerUpload = (selectedFiles) => {
    if (!canUploadHere) {
      showToast.error("Open My Files or a Project Workspace where you have upload permission.");
      return;
    }
    uploader.enqueueFiles(selectedFiles, {
      projectId,
      folderId,
      existingFiles: files,
    });
  };

  const handleCreateFolder = async ({ name, description, color }) => {
    setIsCreatingFolder(true);
    try {
      await fileService.createFolder({
        name,
        description,
        color,
        projectId: projectId || null,
        parentFolderId: folderId || null,
      });
      showToast.success(`Folder "${name}" created`);
      setIsNewFolderOpen(false);
      await fetchWorkspaceData();
    } catch (err) {
      showToast.error(err, "Failed to create folder");
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const handleRenameSubmit = async (resource, newName) => {
    setIsRenaming(true);
    try {
      const id = resource.id || resource._id;
      if (resource.resourceType === "folder") {
        await fileService.renameFolder(id, newName);
      } else {
        await fileService.renameFile(id, newName);
      }
      showToast.success("Renamed successfully");
      setRenameTarget(null);
      await fetchWorkspaceData();
    } catch (err) {
      showToast.error(err, "Failed to rename item");
    } finally {
      setIsRenaming(false);
    }
  };

  const handleToggleStar = async (item) => {
    const id = item.id || item._id;
    try {
      const res =
        item.resourceType === "folder"
          ? await fileService.toggleStarFolder(id)
          : await fileService.toggleStarFile(id);
      showToast.success(res?.message || "Starred status updated");
      await fetchWorkspaceData();
    } catch (err) {
      showToast.error(err, "Failed to update star status");
    }
  };

  const handleTrash = async (item) => {
    const id = item.id || item._id;
    try {
      if (item.resourceType === "folder") {
        await fileService.deleteFolder(id);
      } else {
        await fileService.deleteFile(id);
      }
      showToast.success(`"${item.name}" moved to Trash`);
      await fetchWorkspaceData();
    } catch (err) {
      showToast.error(err, "Failed to move item to Trash");
    }
  };

  const handleRestore = async (item) => {
    const id = item.id || item._id;
    try {
      if (item.resourceType === "folder") {
        await fileService.restoreFolder(id);
      } else {
        await fileService.restoreFile(id);
      }
      showToast.success(`"${item.name}" restored`);
      await fetchWorkspaceData();
    } catch (err) {
      showToast.error(err, "Failed to restore item");
    }
  };

  const handlePermanentDeleteConfirm = async () => {
    if (!permanentDeleteTarget) return;
    setIsDeletingPerm(true);
    try {
      const id = permanentDeleteTarget.id || permanentDeleteTarget._id;
      if (permanentDeleteTarget.resourceType === "folder") {
        await fileService.permanentlyDeleteFolder(id);
      } else {
        await fileService.permanentlyDeleteFile(id);
      }
      showToast.success(`"${permanentDeleteTarget.name}" permanently deleted`);
      setPermanentDeleteTarget(null);
      await fetchWorkspaceData();
    } catch (err) {
      showToast.error(err, "Failed to delete permanently");
    } finally {
      setIsDeletingPerm(false);
    }
  };

  const handleDownload = async (file) => {
    try {
      await triggerAuthorizedFileDownload(file);
    } catch (err) {
      showToast.error(err, "Download failed");
    }
  };

  const handleBulkAction = async (action) => {
    const fileIds = [];
    const folderIds = [];
    selectedIds.forEach((key) => {
      const [kind, id] = key.split(":");
      if (kind === "file") fileIds.push(id);
      if (kind === "folder") folderIds.push(id);
    });
    if (fileIds.length === 0 && folderIds.length === 0) return;

    try {
      const res = await fileService.bulkAction({ action, fileIds, folderIds });
      showToast.success(res?.message || "Bulk action completed");
      await fetchWorkspaceData();
    } catch (err) {
      showToast.error(err, "Bulk action failed");
    }
  };

  const handleToggleSelect = (kind, id) => {
    const key = `${kind}:${id}`;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleSelectAll = () => {
    const total = folders.length + files.length;
    if (selectedIds.size === total) {
      setSelectedIds(new Set());
      return;
    }
    const all = new Set();
    folders.forEach((f) => all.add(`folder:${f.id || f._id}`));
    files.forEach((f) => all.add(`file:${f.id || f._id}`));
    setSelectedIds(all);
  };

  const siblingImages = useMemo(
    () => files.filter((f) => getFileVisualMeta(f).category === "image"),
    [files]
  );

  const menuHandlers = {
    onPreview: (item) => setPreviewTarget(item),
    onDownload: handleDownload,
    onRename: (item) => setRenameTarget(item),
    onMove: (item) => setMoveTarget(item),
    onToggleStar: handleToggleStar,
    onShare: (item) => setShareTarget(item),
    onVersions: (item) => setVersionsTarget(item),
    onActivity: (item) => setActivityTarget(item),
    onTrash: handleTrash,
    onRestore: handleRestore,
    onPermanentDelete: (item) => setPermanentDeleteTarget(item),
  };

  const viewHeader = VIEW_TITLES[view] || VIEW_TITLES["my-files"];
  const isProjectsHub = view === "projects" && !projectId && !debouncedSearch;
  const hasSearchOrFilter = Boolean(debouncedSearch || typeFilter !== "all");

  return (
    <div
      className="relative"
      onDragOver={(e) => {
        if (!canUploadHere) return;
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        setIsDraggingOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        if (canUploadHere && e.dataTransfer?.files?.length > 0) {
          handleTriggerUpload(e.dataTransfer.files);
        }
      }}
    >
      {/* Hidden Multi-File Picker */}
      <input
        type="file"
        ref={fileInputRef}
        multiple
        accept={FILE_ACCEPT_STRING}
        onChange={(e) => {
          if (e.target.files?.length > 0) {
            handleTriggerUpload(e.target.files);
            e.target.value = "";
          }
        }}
        className="hidden"
      />

      {/* Drag & Drop Full Overlay */}
      {isDraggingOver && (
        <div className="fixed inset-0 z-40 bg-indigo-950/40 backdrop-blur-xs flex items-center justify-center p-6 pointer-events-none">
          <div className="bg-white rounded-3xl p-8 border-2 border-dashed border-primary shadow-2xl text-center space-y-2 max-w-sm">
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-primary flex items-center justify-center mx-auto">
              <UploadCloud size={28} />
            </div>
            <p className="text-sm font-bold text-slate-900">
              Drop files to upload
            </p>
            <p className="text-xs text-slate-500">
              {activeFolder?.name
                ? `Uploading into "${activeFolder.name}"`
                : activeProject?.name
                ? `Uploading into "${activeProject.name}" workspace`
                : "Uploading into My Files"}
            </p>
          </div>
        </div>
      )}

      <div className={`flex flex-col ${embedded ? "gap-4" : "lg:flex-row gap-6"}`}>
        {/* Left Navigation Sidebar (Full Drive Mode) */}
        {!embedded && (
          <DriveSidebar
            activeView={view}
            activeProjectId={projectId}
            projects={projects}
            storage={storage}
            canCreateHere={canCreateFolderHere}
            canUploadHere={canUploadHere}
            onSelectView={(nextView) => navigateLocation(nextView, null, null)}
            onSelectProject={(pid) => navigateLocation("projects", pid, null)}
            onNewFolder={() => setIsNewFolderOpen(true)}
            onUploadClick={() => fileInputRef.current?.click()}
          />
        )}

        {/* Main Workspace Panel */}
        <div className="flex-1 min-w-0 space-y-4">
          {/* Header & Actions Bar */}
          <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-100 shadow-card space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight truncate">
                    {embedded
                      ? `${fixedProjectName || activeProject?.name || "Project"} Documents`
                      : activeProject
                      ? activeProject.name
                      : viewHeader.title}
                  </h2>
                  {activeProject && !embedded && (
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-primary text-[10px] font-bold uppercase tracking-wider">
                      Project Workspace
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {activeProject
                    ? "Authorized project members share documents and folders here according to their permissions"
                    : viewHeader.subtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {embedded && (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={!canCreateFolderHere}
                      onClick={() => setIsNewFolderOpen(true)}
                      className="rounded-lg"
                    >
                      <FolderPlus size={14} className="mr-1.5" />
                      New Folder
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!canUploadHere}
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-lg"
                    >
                      <Upload size={14} className="mr-1.5" />
                      Upload
                    </Button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setIsWorkspaceActivityOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  title="View document activity log"
                >
                  <Activity size={14} className="text-slate-400" />
                  <span className="hidden sm:inline">Activity</span>
                </button>

                <ViewToggle
                  value={displayMode}
                  onChange={setDisplayMode}
                  ariaLabel="File display mode"
                />
              </div>
            </div>

            {/* Search, Type Filters & Sort Controls */}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search files, folders, extensions, or projects..."
                  className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by file type"
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  {FILE_TYPE_FILTERS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Sort files by"
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  {SORT_OPTIONS.map((s) => (
                    <option key={s.id} value={s.id}>
                      Sort: {s.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                  title="Toggle sort direction"
                >
                  <ArrowUpDown size={13} />
                  <span>{sortDir === "asc" ? "Asc" : "Desc"}</span>
                </button>
              </div>
            </div>

            {/* Breadcrumbs Navigation */}
            {(projectId || folderId || breadcrumbs.length > 0) && (
              <nav
                aria-label="Folder breadcrumbs"
                className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-100 text-xs"
              >
                <button
                  type="button"
                  onClick={() =>
                    navigateLocation(
                      fixedProjectId ? "projects" : view,
                      fixedProjectId || null,
                      null
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-slate-100 text-slate-600 font-semibold cursor-pointer"
                >
                  {fixedProjectId ? <FolderKanban size={13} /> : <Home size={13} />}
                  <span>
                    {fixedProjectId
                      ? fixedProjectName || activeProject?.name || "Workspace"
                      : view === "projects"
                      ? "Project Documents"
                      : "My Files"}
                  </span>
                </button>

                {breadcrumbs.map((crumb, idx) => {
                  if (fixedProjectId && crumb.type === "project") return null;
                  const isLast = idx === breadcrumbs.length - 1;
                  return (
                    <React.Fragment key={crumb.id || idx}>
                      <ChevronRight size={13} className="text-slate-300 shrink-0" />
                      <button
                        type="button"
                        disabled={isLast}
                        onClick={() =>
                          navigateLocation(
                            crumb.projectId ? "projects" : "my-files",
                            crumb.projectId || null,
                            crumb.folderId || null
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg truncate max-w-44 ${
                          isLast
                            ? "bg-indigo-50 text-primary font-bold"
                            : "hover:bg-slate-100 text-slate-600 font-semibold cursor-pointer"
                        }`}
                      >
                        {crumb.name}
                      </button>
                    </React.Fragment>
                  );
                })}
              </nav>
            )}
          </div>

          {/* Bulk Selection Toolbar */}
          {selectedIds.size > 0 && (
            <div className="bg-slate-900 text-white rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs animate-in fade-in">
              <span className="font-bold">
                {selectedIds.size} item{selectedIds.size > 1 ? "s" : ""} selected
              </span>
              <div className="flex items-center gap-2">
                {view === "trash" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleBulkAction("restore")}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw size={13} />
                      Restore Selected
                    </button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      leftIcon={Trash2}
                      onClick={() => handleBulkAction("permanent_delete")}
                    >
                      Delete Forever
                    </Button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleBulkAction("star")}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Star size={13} className="text-amber-400" />
                      Star
                    </button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      leftIcon={Trash2}
                      onClick={() => handleBulkAction("trash")}
                    >
                      Move to Trash
                    </Button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
                  title="Clear selection"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

          {/* Content Area */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div
                  key={n}
                  className="h-44 rounded-2xl bg-white border border-slate-100 animate-pulse p-4"
                />
              ))}
            </div>
          ) : isProjectsHub ? (
            <ProjectWorkspacesGrid
              projects={projects}
              onOpenProject={(pid) => navigateLocation("projects", pid, null)}
            />
          ) : folders.length === 0 && files.length === 0 ? (
            <DriveEmptyState
              isTrashView={view === "trash"}
              hasSearchOrFilter={hasSearchOrFilter}
              canUpload={canUploadHere}
              onClearFilters={() => {
                setSearch("");
                setTypeFilter("all");
              }}
              onUploadClick={() => fileInputRef.current?.click()}
            />
          ) : displayMode === "grid" ? (
            <DriveGridView
              folders={folders}
              files={files}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onOpenFolder={(folder) =>
                navigateLocation(
                  folder.projectId ? "projects" : "my-files",
                  folder.projectId || null,
                  folder.id || folder._id
                )
              }
              onOpenFile={(file) => setPreviewTarget(file)}
              menuHandlers={menuHandlers}
              isTrashView={view === "trash"}
            />
          ) : (
            <DriveListView
              folders={folders}
              files={files}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onSelectAll={handleSelectAll}
              onOpenFolder={(folder) =>
                navigateLocation(
                  folder.projectId ? "projects" : "my-files",
                  folder.projectId || null,
                  folder.id || folder._id
                )
              }
              onOpenFile={(file) => setPreviewTarget(file)}
              menuHandlers={menuHandlers}
              isTrashView={view === "trash"}
            />
          )}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between bg-white rounded-2xl px-4 py-3 border border-slate-100 text-xs">
              <span className="text-slate-500 font-medium">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} files)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} />
                  Prev
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                >
                  Next
                  <ChevronRight size={14} />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Floating Upload Manager & Modals */}
      <UploadManagerPanel
        uploadQueue={uploader.uploadQueue}
        onCancel={uploader.cancelUpload}
        onRetry={uploader.retryUpload}
        onClearCompleted={uploader.clearCompletedUploads}
      />

      <DuplicateFileModal
        prompt={uploader.duplicatePrompt}
        onResolve={uploader.resolveDuplicatePrompt}
      />

      <FolderFormModal
        isOpen={isNewFolderOpen}
        onClose={() => setIsNewFolderOpen(false)}
        onSubmit={handleCreateFolder}
        parentFolderName={activeFolder?.name || ""}
        projectName={activeProject?.name || fixedProjectName || ""}
        isSubmitting={isCreatingFolder}
      />

      <RenameResourceModal
        resource={renameTarget}
        onClose={() => setRenameTarget(null)}
        onSubmit={handleRenameSubmit}
        isSubmitting={isRenaming}
      />

      <MoveResourceModal
        resource={moveTarget}
        onClose={() => setMoveTarget(null)}
        onMoved={fetchWorkspaceData}
      />

      <SharePermissionsModal
        resource={shareTarget}
        onClose={() => setShareTarget(null)}
        onSaved={fetchWorkspaceData}
      />

      <FileVersionsModal
        file={versionsTarget}
        onClose={() => setVersionsTarget(null)}
        onVersionUpdated={fetchWorkspaceData}
      />

      <FileActivityModal
        resource={activityTarget}
        projectId={!activityTarget ? projectId : null}
        projectName={!activityTarget ? activeProject?.name || fixedProjectName : ""}
        isOpen={Boolean(activityTarget) || isWorkspaceActivityOpen}
        onClose={() => {
          setActivityTarget(null);
          setIsWorkspaceActivityOpen(false);
        }}
      />

      {previewTarget && (
        <Suspense fallback={null}>
          <FilePreviewModal
            file={previewTarget}
            siblingImages={siblingImages}
            onSelectFile={setPreviewTarget}
            onClose={() => setPreviewTarget(null)}
            onOpenVersions={(f) => setVersionsTarget(f)}
            onOpenShare={(f) => setShareTarget(f)}
            onOpenActivity={(f) => setActivityTarget(f)}
          />
        </Suspense>
      )}

      <ConfirmationModal
        isOpen={Boolean(permanentDeleteTarget)}
        title={`Delete "${permanentDeleteTarget?.name}" Permanently?`}
        message={
          permanentDeleteTarget?.resourceType === "folder"
            ? "This will permanently remove the folder, all subfolders, and all contained files and versions from cloud storage. This action cannot be undone."
            : "This will permanently delete the file and all of its version history from cloud storage. This action cannot be undone."
        }
        confirmLabel="Delete Permanently"
        isLoading={isDeletingPerm}
        onConfirm={handlePermanentDeleteConfirm}
        onClose={() => setPermanentDeleteTarget(null)}
      />
    </div>
  );
};

export default DriveWorkspace;
