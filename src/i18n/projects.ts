import type { Project } from "@/content/projects";
import { projectHref, type Locale } from "./routing";
import type { Dictionary } from "./dictionary";

/** A project's copy in one language (messages: Projects.items.<id>). */
export type ProjectCopy = {
  name: string;
  category: string;
  summary: string;
  description?: string[];
  features?: string[];
  caseStudy?: { challenge: string; approach: string; outcome?: string };
};

/** A project with its copy, status label and page address in the current language. */
export type LocalizedProject = Project & ProjectCopy & { statusLabel: string; href: string };

export function localizeProject(project: Project, dict: Dictionary, locale: Locale): LocalizedProject {
  const copy = (dict.Projects.items as Record<string, ProjectCopy>)[project.id];
  if (!copy) throw new Error(`Missing copy for project "${project.id}" in messages/${locale}.json (Projects.items).`);
  return {
    ...project,
    ...copy,
    statusLabel: dict.Projects.status[project.status],
    href: projectHref(locale, project.slug),
  };
}
