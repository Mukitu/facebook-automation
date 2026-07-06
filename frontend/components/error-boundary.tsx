"use client";

import * as React from "react";
import { AlertTriangle, RefreshCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error) {
    console.error("[ErrorBoundary]", error);
  }

  reset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
          <AlertTriangle className="h-12 w-12 text-destructive" />
          <h2 className="mt-4 text-2xl font-bold">Something went wrong</h2>
          <p className="mt-2 max-w-md text-muted-foreground">
            {this.state.error?.message || "An unexpected error has occurred."}
          </p>
          <div className="mt-6 flex gap-2">
            <Button onClick={() => location.reload()} variant="outline">
              <RefreshCcw className="h-4 w-4" /> Reload
            </Button>
            <Button onClick={this.reset}>Try again</Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
