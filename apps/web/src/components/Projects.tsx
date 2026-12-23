"use client";

import { useState } from "react";
import { COLORS } from "@gmt/core";
import { request } from "./api";
import { COLOR_NAME, DOT } from "./colors";
import type { Project } from "./types";
import { Trash2 } from "lucide-react";
import { IconButton, Modal, ask } from "./ui";

export function Projects({ projects, onClose, onChange }: { projects: Project[]; onClose: () => void; onChange: () => Promise<void> }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const run = async (work: Promise<unknown>) => {
    try {
      setError("");
      await work;
      await onChange();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Modal title="Projetos" description="Agrupe tarefas e dê uma cor a cada grupo." onClose={onClose}>
      <div className="space-y-3">
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            run(request("/api/projects", "POST", { name }));
            setName("");
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Novo projeto…" aria-label="Novo projeto" maxLength={60} />
          <button className="btn-primary">Criar</button>
        </form>
        {projects.map((p) => (
          <div key={p.id} className="flex items-center gap-2">
            <span className={`h-3 w-3 shrink-0 rounded-full ${DOT[p.color ?? "gray"]}`} />
            <input
              defaultValue={p.name}
              aria-label={`Nome de ${p.name}`}
              onBlur={(e) => e.target.value.trim() && e.target.value !== p.name && run(request(`/api/projects/${p.id}`, "PATCH", { name: e.target.value }))}
            />
            <select className="!w-32" aria-label={`Cor de ${p.name}`} value={p.color ?? ""} onChange={(e) => run(request(`/api/projects/${p.id}`, "PATCH", { color: e.target.value || null }))}>
              <option value="">Sem cor</option>
              {COLORS.map((c) => (
                <option key={c} value={c}>{COLOR_NAME[c]}</option>
              ))}
            </select>
            <IconButton
              icon={Trash2}
              label={`Excluir ${p.name}`}
              className="hover:!text-red-600"
              onClick={async () => {
                if (await ask({ title: `Excluir o projeto "${p.name}"?`, message: "As tarefas continuam, sem projeto.", confirm: "Excluir", danger: true })) run(request(`/api/projects/${p.id}`, "DELETE"));
              }}
            />
          </div>
        ))}
      </div>
    </Modal>
  );
}
