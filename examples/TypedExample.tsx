import React from "react";
import { UniversalTable, type TableHeader } from "mui-universal-table";

type Ticket = { id: number; subject: string; priority: number };

const headers: TableHeader[] = [
  { id: "subject", label: "Subject", searchable: true },
  { id: "priority", label: "Priority", numeric: true },
];

const tickets: Ticket[] = [{ id: 101, subject: "Update profile", priority: 2 }];

export default function TypedExample() {
  return <UniversalTable name="Tickets" data={tickets} headers={headers} />;
}
