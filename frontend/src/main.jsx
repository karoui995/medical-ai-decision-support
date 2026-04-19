import React, { useState } from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import AgentsDashboard from "./AgentsDashboard.jsx";

function Root() {
  const [page, setPage] = useState("predictor");
  return page === "agents"
    ? <AgentsDashboard onBack={() => setPage("predictor")} />
    : <App onAgents={() => setPage("agents")} />;
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<React.StrictMode><Root /></React.StrictMode>);
