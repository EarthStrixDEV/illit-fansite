"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Tab, TabGroup } from "@/components/ui/Tab";
import { useToast } from "@/components/ui/Toast";

export function ToastDemo() {
  const toast = useToast();
  return (
    <Button variant="secondary" onClick={() => toast("Added to your queue")}>
      Show toast
    </Button>
  );
}

export function ModalDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Open modal
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Lightbox title">
        <p className="text-muted">
          Modal on desktop, bottom sheet on phones. Escape or a click outside
          closes it.
        </p>
        <p className="text-sm text-muted">Credit: [photo credit]</p>
      </Modal>
    </>
  );
}

export function TabDemo() {
  const [current, setCurrent] = useState("Japanese");
  return (
    <TabGroup label="Release type">
      {["All", "Japanese", "Collabs & OST"].map((name) => (
        <Tab
          key={name}
          selected={current === name}
          onClick={() => setCurrent(name)}
        >
          {name}
        </Tab>
      ))}
    </TabGroup>
  );
}
