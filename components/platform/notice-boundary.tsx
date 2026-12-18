"use client";

import { Component, type ReactNode } from "react";

// The notice is optional. If it ever fails to render, the rest of the page must keep working.
export class NoticeBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
