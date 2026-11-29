"use client";

import { Component, type ReactNode } from "react";

type Props = {
  /** Rendered instead of the children once anything below throws. */
  fallback: ReactNode;
  /** Called once with the error, e.g. to tell the page the whole scene is gone. */
  onError?: (error: unknown) => void;
  children: ReactNode;
};

/** Catches a render or load error below it (a bad .glb, no WebGL) so one failure never takes the page down. */
export class SceneBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    this.props.onError?.(error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
