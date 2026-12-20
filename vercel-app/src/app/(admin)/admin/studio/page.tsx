"use client";
import Link from "next/link";
export default function Studio() {
  return (
    <section>
      <h1>No-Code Studio</h1>
      <p>Three builders share one versioned metadata schema. Published pages enforce server-side RBAC.</p>
      <p><Link href="/admin/studio/fields">1. Custom Field Builder</Link></p>
      <p><Link href="/admin/studio/forms">2. Custom Form Builder</Link></p>
      <p><Link href="/admin/studio/pages">3. Custom Page Builder</Link></p>
    </section>
  );
}
