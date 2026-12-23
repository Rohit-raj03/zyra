import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { IncomingCallModal } from "../../features/timeline/components/IncomingCallModal.jsx";
import {
  connectSocket,
  disconnectSocket,
  emitSocketEvent,
} from "../../shared/services/socket.service.js";
import { getUserPresence } from "../../shared/utils/presence.js";
import { SOCKET_EVENTS } from "../../shared/constants/socketEvents.js";
import { refreshAccessTokenSingleFlight } from "../../shared/api/axios.js";
import {
  setPresenceSnapshot,
  updatePresenceUser,
} from "../../shared/hooks/usePresence.js";
import {
  pushIncomingNotification,
  applyRealtimeNotificationRead,
  applyRealtimeNotificationReadAll,
  applyRealtimeNotificationDeleted,
} from "../../features/notifications/hooks/useNotifications.js";
import {
  addTask,
  updateTask,
  deleteTask,
} from "../../features/tasks/store/taskSlice.js";
import {
  addProject,
  updateProject,
  deleteProject,
} from "../../features/projects/store/projectSlice.js";
import { showToast } from "../../shared/utils/toast.js";
import { messageService } from "../../features/messages/services/message.service.js";
import {
  setChatSummaries,
  handleIncomingDmSummary,
} from "../../features/messages/store/chatMetaStore.js";

/**
 * Manages the single authenticated Socket.IO connection for the app session
 * and synchronizes real-time notifications, tasks, projects, and presence.
 */
export const RealtimeProvider = ({ children }) => {
  const dispatch = useDispatch();
  const isAuthenticated = useSelector((state) => state.auth?.isAuthenticated);
  const token = useSelector((state) => state.auth?.token);
  const [activeSocket, setActiveSocket] = useState(null);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      disconnectSocket();
      setActiveSocket(null);
      return undefined;
    }

    messageService
      .getSummaries()
      .then((res) => {
        if (res?.summaries || res?.channelSummaries) {
          setChatSummaries({
            summaries: res.summaries || {},
            channelSummaries: res.channelSummaries || {},
          });
        }
      })
      .catch(() => {});

    const socket = connectSocket(token, {
      onTokenExpired: async () => {
        const refreshed = await refreshAccessTokenSingleFlight();
        return refreshed?.accessToken || refreshed?.token || null;
      },
    });

    if (!socket) {
      setActiveSocket(null);
      return undefined;
    }
    setActiveSocket(socket);

    const handlePresenceList = (payload) => {
      setPresenceSnapshot(payload?.users || []);
    };

    const handlePresenceUpdate = (payload) => {
      updatePresenceUser(payload || {});
    };

    const handleNotificationNew = (notification) => {
      pushIncomingNotification(notification);
      if (notification?.title) {
        showToast.info(
          notification.message
            ? `${notification.title}: ${notification.message}`
            : notification.title,
        );
      }
    };

    const handleNotificationRead = (payload) => {
      applyRealtimeNotificationRead(payload || {});
    };

    const handleNotificationReadAll = () => {
      applyRealtimeNotificationReadAll();
    };

    const handleNotificationDeleted = (payload) => {
      applyRealtimeNotificationDeleted(payload || {});
    };

    const handleTaskCreated = (task) => {
      if (task) dispatch(addTask(task));
    };

    const handleTaskUpdated = (task) => {
      if (task) dispatch(updateTask(task));
    };

    const handleTaskDeleted = (payload) => {
      const id = payload?.taskId || payload?.id || payload?._id || payload;
      if (id) dispatch(deleteTask(id));
    };

    const handleProjectCreated = (project) => {
      if (project) dispatch(addProject(project));
    };

    const handleProjectUpdated = (project) => {
      if (project) dispatch(updateProject(project));
    };

    const handleProjectDeleted = (payload) => {
      const id = payload?.projectId || payload?.id || payload?._id || payload;
      if (id) dispatch(deleteProject(id));
    };

    const handleConnect = () => {
      const currentStatus = getUserPresence();
      if (currentStatus && currentStatus !== "online") {
        emitSocketEvent(SOCKET_EVENTS.PRESENCE_STATUS, { status: currentStatus });
      }
    };

    const handleMessageNew = (msg) => {
      handleIncomingDmSummary(msg);
    };

    socket.on("connect", handleConnect);
    socket.on(SOCKET_EVENTS.MESSAGE_NEW, handleMessageNew);
    socket.on(SOCKET_EVENTS.PRESENCE_LIST, handlePresenceList);
    socket.on(SOCKET_EVENTS.PRESENCE_UPDATE, handlePresenceUpdate);
    socket.on(SOCKET_EVENTS.NOTIFICATION_NEW, handleNotificationNew);
    socket.on(SOCKET_EVENTS.NOTIFICATION_READ, handleNotificationRead);
    socket.on(SOCKET_EVENTS.NOTIFICATION_READ_ALL, handleNotificationReadAll);
    socket.on(SOCKET_EVENTS.NOTIFICATION_DELETED, handleNotificationDeleted);
    socket.on(SOCKET_EVENTS.TASK_CREATED, handleTaskCreated);
    socket.on(SOCKET_EVENTS.TASK_UPDATED, handleTaskUpdated);
    socket.on(SOCKET_EVENTS.TASK_DELETED, handleTaskDeleted);
    socket.on(SOCKET_EVENTS.PROJECT_CREATED, handleProjectCreated);
    socket.on(SOCKET_EVENTS.PROJECT_UPDATED, handleProjectUpdated);
    socket.on(SOCKET_EVENTS.PROJECT_DELETED, handleProjectDeleted);

    return () => {
      socket.off("connect", handleConnect);
      socket.off(SOCKET_EVENTS.MESSAGE_NEW, handleMessageNew);
      socket.off(SOCKET_EVENTS.PRESENCE_LIST, handlePresenceList);
      socket.off(SOCKET_EVENTS.PRESENCE_UPDATE, handlePresenceUpdate);
      socket.off(SOCKET_EVENTS.NOTIFICATION_NEW, handleNotificationNew);
      socket.off(SOCKET_EVENTS.NOTIFICATION_READ, handleNotificationRead);
      socket.off(SOCKET_EVENTS.NOTIFICATION_READ_ALL, handleNotificationReadAll);
      socket.off(SOCKET_EVENTS.NOTIFICATION_DELETED, handleNotificationDeleted);
      socket.off(SOCKET_EVENTS.TASK_CREATED, handleTaskCreated);
      socket.off(SOCKET_EVENTS.TASK_UPDATED, handleTaskUpdated);
      socket.off(SOCKET_EVENTS.TASK_DELETED, handleTaskDeleted);
      socket.off(SOCKET_EVENTS.PROJECT_CREATED, handleProjectCreated);
      socket.off(SOCKET_EVENTS.PROJECT_UPDATED, handleProjectUpdated);
      socket.off(SOCKET_EVENTS.PROJECT_DELETED, handleProjectDeleted);
    };
  }, [isAuthenticated, token, dispatch]);

  return (
    <>
      {children}
      <IncomingCallModal socket={activeSocket} />
    </>
  );
};

export default RealtimeProvider;
