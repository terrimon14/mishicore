/**
 * Portfolio data. To publish a project, add an entry here and its copy under Projects.items.<id>
 * in messages/es.json and messages/en.json: the showcase on the home page and the project page
 * (/es/proyectos/[slug], /en/projects/[slug]) are generated from both (no CMS or database yet).
 *
 * A case study, when there is one, is copy too: Projects.items.<id>.caseStudy.
 *
 * Rules: nothing here is invented. Clients, results and figures appear only when they are real
 * and verifiable. Without real screenshots, a project can use a live HTML interface (`mockup`),
 * always labelled as a demonstration.
 */
export type ProjectStatus = "en-desarrollo" | "publicado" | "en-preparacion";

export type ProjectImage = { src: string; alt: string; width: number; height: number };

export type Project = {
  id: string;
  slug: string;
  cover: ProjectImage | null;
  gallery: ProjectImage[];
  technologies: string[];
  status: ProjectStatus;
  demoUrl?: string;
  productUrl?: string;
  /** Optional accent for the project's own surfaces (defaults to the brand amber). */
  accent?: string;
  /** The product's own identity assets, shown unaltered. */
  brand?: { wordmark: ProjectImage; mark?: ProjectImage };
  /** A live HTML interface used while there are no real screenshots. Always labelled as a demonstration. */
  mockup?: "mishistock";
  /** A reserved slot shown during development. Never presented as a real project; it has no page. */
  placeholder?: boolean;
};

/** Show the clearly labelled reserved slots next to the published work. */
export const SHOW_RESERVED_SLOTS = true;

export const projects: Project[] = [
  {
    id: "p01",
    slug: "mishistock",
    cover: null,
    gallery: [],
    technologies: [],
    status: "en-desarrollo",
    brand: {
      wordmark: { src: "/products/mishistock/wordmark-full-1200.webp", alt: "MishiStock", width: 1200, height: 300 },
      mark: { src: "/products/mishistock/logo-mark-128.webp", alt: "", width: 128, height: 128 },
    },
    mockup: "mishistock",
  },
  {
    id: "r02",
    slug: "caso-02",
    cover: null,
    gallery: [],
    technologies: [],
    status: "en-preparacion",
    placeholder: true,
  },
  {
    id: "r03",
    slug: "caso-03",
    cover: null,
    gallery: [],
    technologies: [],
    status: "en-preparacion",
    placeholder: true,
  },
];

export const publishedProjects = projects.filter(project => !project.placeholder);
export const showcaseProjects = SHOW_RESERVED_SLOTS ? projects : publishedProjects;
export const projectBySlug = (slug: string) => publishedProjects.find(project => project.slug === slug);
