import React, { useState } from "react";
import { Outlet } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { Sidebar } from "./Sidebar.jsx";
import { Navbar } from "./Navbar.jsx";
import { Modal } from "../ui/Modal.jsx";
import { TaskDetails } from "../../../features/tasks/components/TaskDetails.jsx";
import {
  openTaskOverview,
  closeTaskOverview,
} from "../../../features/tasks/store/taskSlice.js";

/**
 * Shared Layout Component: MainLayout
 * Layer: shared/components/layout/
 * Responsibility: Shell container assembling the Sidebar, Navbar, main canvas, and
 * global Task Overview modal triggered from Dashboard, Notifications, and Search.
 */
export const MainLayout = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const dispatch = useDispatch();
  const overviewTask = useSelector((state) => state.tasks?.overviewTask);

  const overviewTaskId =
    typeof overviewTask === "string"
      ? overviewTask
      : overviewTask?.id || overviewTask?._id;

  return (
    <div className="flex h-screen bg-surface-page overflow-hidden font-sans">
      {/* Sidebar Rail */}
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Navbar onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)} />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          <Outlet />
        </main>
      </div>

      {/* Global Task Overview Modal */}
      <Modal
        isOpen={Boolean(overviewTask)}
        onClose={() => dispatch(closeTaskOverview())}
        title="Task Overview"
        maxWidth="max-w-2xl"
      >
        {overviewTask && (
          <TaskDetails
            task={typeof overviewTask === "object" ? overviewTask : null}
            taskId={overviewTaskId}
            onUpdate={(updated) => dispatch(openTaskOverview(updated))}
            onDelete={() => dispatch(closeTaskOverview())}
            onClose={() => dispatch(closeTaskOverview())}
          />
        )}
      </Modal>
    </div>
  );
};

export default MainLayout;
