import "./boot-guard"; // must be first: visible diagnostics for any startup failure
import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App.tsx";

class Boundary extends React.Component<{ children: React.ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidCatch(err: Error) {
    window.dispatchEvent(new ErrorEvent("error", { error: err, message: err.message }));
  }
  render() {
    if (this.state.err) return null; // boot-guard renders the diagnostic panel
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <Boundary>
    <App />
  </Boundary>
);
