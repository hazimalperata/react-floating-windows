import { Component, type ReactNode } from "react";

type Props = { onError: (error: Error) => void; children?: ReactNode };

export class ErrorCatcher extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error) {
    this.props.onError(error);
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}
