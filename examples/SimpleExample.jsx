import React from "react";
import { UniversalTable } from "mui-universal-table";

const headers = [
  { id: "name", label: "Name", searchable: true },
  { id: "email", label: "Email", searchable: true },
  { id: "tickets", label: "Open tickets", numeric: true },
];

const data = [
  { name: "Ari Chen", email: "ari@example.com", tickets: 3 },
  { name: "Sam Rivera", email: "sam@example.com", tickets: 1 },
];

export default function SimpleExample() {
  return <UniversalTable name="Support team" headers={headers} data={data} />;
}
