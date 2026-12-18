import React from "react";
import { TASK_STATUS } from "../../../shared/constants/taskStatus.js";
import { SegmentedTabs } from "../../../shared/components/ui/SegmentedTabs.jsx";

const STATUS_LABELS = {
  [TASK_STATUS.TODO]: "To Do",
  [TASK_STATUS.IN_PROGRESS]: "In Progress",
  [TASK_STATUS.IN_REVIEW]: "In Review",
  [TASK_STATUS.COMPLETED]: "Completed",
};

export const TaskFilter = ({ currentFilter, onFilterChange }) => {
  const filterOptions = [
    { id: "ALL", label: "All Tasks" },
    { id: "INDIVIDUAL", label: "Self / Individual" },
    { id: "OVERDUE", label: "Overdue" },
    ...Object.values(TASK_STATUS).map((status) => ({
      id: status,
      label: STATUS_LABELS[status] || status.replace("_", " "),
    })),
  ];

  return (
    <SegmentedTabs
      tabs={filterOptions}
      activeTab={currentFilter}
      onChange={onFilterChange}
      ariaLabel="Filter tasks by status"
      scrollable
      className="md:w-fit"
    />
  );
};
