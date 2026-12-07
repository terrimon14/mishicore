import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { locale as rootLocale } from "next/root-params";
import { getTranslations } from "next-intl/server";
import { projectBySlug, publishedProjects } from "@/content/projects";
import { Brand } from "@/components/Navigation";
import LangSwitch from "@/components/LangSwitch";
import Icon from "@/components/Icon";
import ProjectMockup from "@/components/ProjectMockup";
import { getDictionary } from "@/i18n/dictionary";
import { localizeProject } from "@/i18n/projects";
import { brand, logo } from "@/content/site";
import { defaultLocale, hasLocale, homeHref, locales, ogLocale, projectHref, type Locale } from "@/i18n/routing";
import { alternates } from "@/i18n/seo";

/**
 * Only published projects get a page; reserved slots and unknown slugs return 404.
 * Served at /es/proyectos/<slug> and /en/projects/<slug> (src/proxy.ts maps the English folder).
 */
export function generateStaticParams() {
  return publishedProjects.map(project => ({ slug: project.slug }));
}

const currentLocale = async (): Promise<Locale> => {
  const value = await rootLocale();
  return hasLocale(value) ? value : defaultLocale;
};

export async function generateMetadata({ params }: PageProps<"/[locale]/proyectos/[slug]">): Promise<Metadata> {
  const found = projectBySlug((await params).slug);
  if (!found) return {};
  const locale = await currentLocale();
  const project = localizeProject(found, await getDictionary(), locale);
  const t = await getTranslations("Meta");
  const title = t("projectTitle", { name: project.name });
  return {
    title,
    description: project.summary,
    alternates: alternates(locale, code => projectHref(code, project.slug)),
    openGraph: {
      title, description: project.summary, url: project.href, siteName: brand, type: "website",
      locale: ogLocale[locale], alternateLocale: locales.filter(other => other !== locale).map(other => ogLocale[other]),
      images: [{ url: logo, width: 1261, height: 1247, alt: brand }],
    },
  };
}

export default async function ProjectPage({ params }: PageProps<"/[locale]/proyectos/[slug]">) {
  const found = projectBySlug((await params).slug);
  if (!found) notFound();
  const locale = await currentLocale();
  const dict = await getDictionary();
  const project = localizeProject(found, dict, locale);
  const copy = dict.Projects.page;
  const home = homeHref(locale);

  return <>
    <header className="subpage-head">
      <div className="frame wrap subpage-bar">
        <Brand href={home} label={dict.Nav.home} />
        <div className="subpage-actions">
          <LangSwitch locale={locale} label={dict.Language.label} names={dict.Language.names}
            links={Object.fromEntries(locales.map(code => [code, projectHref(code, project.slug)])) as Record<Locale, string>} />
          <a className="button secondary" href={`${home}#proyectos`}><Icon name="arrow" size={16} /><span>{copy.back}</span></a>
        </div>
      </div>
    </header>
    <main id="contenido" className="project-page">
      <section className="frame wrap project-hero" aria-labelledby="project-title">
        <p className="showcase-meta"><span>{project.category}</span><span className="status">{project.statusLabel}</span></p>
        <h1 id="project-title">{project.name}</h1>
        <p className="project-summary">{project.summary}</p>
      </section>
      <section className="frame wrap project-body" aria-label={copy.details}>
        <div className="project-visual">
          {project.brand && <div className="slide-brand"><Image src={project.brand.wordmark.src} width={project.brand.wordmark.width} height={project.brand.wordmark.height} alt={project.brand.wordmark.alt} unoptimized /></div>}
          <ProjectMockup project={project} demo={dict.Projects.demo} />
          {project.mockup && <p className="project-caveat">{copy.caveat}</p>}
        </div>
        <div className="project-text">
          {project.description?.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
          {project.features && <><h2>{copy.features}</h2><ul className="project-features">{project.features.map(feature => <li key={feature}>{feature}</li>)}</ul></>}
          <h2>{copy.technologies}</h2>
          {project.technologies.length ? <ul className="showcase-tech">{project.technologies.map(name => <li key={name}>{name}</li>)}</ul>
            : <p className="project-pending">{copy.techPending}</p>}
          {project.caseStudy && <><h2>{copy.caseStudy}</h2><p>{project.caseStudy.challenge}</p><p>{project.caseStudy.approach}</p>{project.caseStudy.outcome && <p>{project.caseStudy.outcome}</p>}</>}
          <div className="project-actions">
            {project.demoUrl && <a className="button secondary" href={project.demoUrl}><span>{copy.demo}</span><Icon name="arrow-up-right" /></a>}
            {project.productUrl && <a className="button secondary" href={project.productUrl}><span>{copy.product}</span><Icon name="arrow-up-right" /></a>}
            <a className="button primary" href={`${home}#contacto`}><span>{copy.talk}</span><Icon name="arrow-up-right" /></a>
          </div>
        </div>
      </section>
    </main>
  </>;
}
