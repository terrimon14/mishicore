import type { Metadata } from "next";
import { locale as rootLocale } from "next/root-params";
import { getTranslations } from "next-intl/server";
import Navigation, { Brand, SectionLinks } from "@/components/Navigation";
import ContactForm from "@/components/ContactForm";
import Experience from "@/components/Experience";
import Icon from "@/components/Icon";
import Services from "@/components/sections/Services";
import Technology from "@/components/sections/Technology";
import Showcase from "@/components/sections/Showcase";
import Words, { wordCount } from "@/components/Words";
import HeroCore from "@/components/visuals/HeroCore";
import ModularCore from "@/components/visuals/ModularCore";
import ContactSignal from "@/components/visuals/ContactSignal";
import HeroTitle from "@/components/visuals/HeroTitle";
import AmberFlow from "@/components/visuals/AmberFlow";
import { ContactEmail, FooterSocial, localWhatsappLink, SocialHub, WhatsAppDirect } from "@/components/Channels";
import WhatsAppFloat from "@/components/WhatsAppFloat";
import { CONTACT_EMAIL } from "@/content/contact";
import { showcaseProjects } from "@/content/projects";
import { getDictionary } from "@/i18n/dictionary";
import { localizeProject } from "@/i18n/projects";
import { defaultLocale, hasLocale, homeHref, locales, type Locale } from "@/i18n/routing";
import { alternates } from "@/i18n/seo";

const currentLocale = async (): Promise<Locale> => {
  const value = await rootLocale();
  return hasLocale(value) ? value : defaultLocale;
};

export async function generateMetadata(): Promise<Metadata> {
  return { alternates: alternates(await currentLocale(), homeHref) };
}

export default async function Home() {
  const locale = await currentLocale();
  const dict = await getDictionary();
  const t = await getTranslations();
  const { Nav: nav, About: about, Contact: contact, Footer: footer } = dict;
  const projects = showcaseProjects.map(project => localizeProject(project, dict, locale));
  const lang = {
    locale,
    links: Object.fromEntries(locales.map(code => [code, homeHref(code)])) as Record<Locale, string>,
    label: t("Language.label"),
    names: dict.Language.names,
  };

  return <>
    <Navigation copy={nav} lang={lang} />
    <main id="contenido" tabIndex={-1}>
      <Experience />
      <section id="inicio" className="hero" aria-labelledby="hero-title" tabIndex={-1} data-enter>
        <AmberFlow />
        <div className="frame wrap hero-grid">
          <div className="hero-copy hero-text">
            <HeroTitle />
            <p className="hero-lead" data-enter>{t("Hero.lead")}</p>
            <div className="hero-actions" data-enter>
              <a className="button primary" data-magnetic href="#contacto"><span>{nav.start}</span><Icon name="arrow-up-right" /></a>
              <a className="button secondary" href="#servicios"><span>{nav.explore}</span><Icon name="arrow-down" /></a>
            </div>
          </div>
          <HeroCore />
        </div>
        <a className="scroll-cue" href="#nosotros" aria-label={`${nav.scroll}: ${about.title}`}><span aria-hidden="true">{nav.scroll}</span><i aria-hidden="true" /></a>
      </section>

      <section id="nosotros" className="light surface about" aria-labelledby="about-title" tabIndex={-1}>
        <div className="frame wrap about-grid">
          <h2 id="about-title" data-reveal="words"><Words text={about.title} /></h2>
          <p className="about-body">{about.body}</p>
          <ModularCore />
          <ol className="principles">
            {about.principles.map(([title, detail]) => <li key={title}><h3>{title}</h3><p>{detail}</p></li>)}
          </ol>
        </div>
      </section>

      <Services copy={dict.Services} />

      <section id="proyectos" className="surface projects" aria-labelledby="projects-title" tabIndex={-1}>
        <div className="frame wrap projects-grid">
          <header className="projects-head">
            <h2 id="projects-title" data-reveal="words"><Words text={dict.Projects.title} /></h2>
            <p>{dict.Projects.intro}</p>
          </header>
          <Showcase projects={projects} title={dict.Projects.title} copy={dict.Projects.rail} demo={dict.Projects.demo} />
        </div>
      </section>

      <Technology copy={dict.Technology} />

    </main>
    <footer id="contacto" className="closing contact" aria-labelledby="contact-title" tabIndex={-1}>
      <div className="frame wrap closing-wrap">
        <div className="contact-grid">
          <div className="contact-intro">
            <h2 id="contact-title" data-reveal="words"><Words text={contact.title[0]} />{" "}<span className="dim"><Words text={contact.title[1]} start={wordCount(contact.title[0])} /></span></h2>
            <p>{contact.body}</p>
            <ContactEmail />
          </div>
          <ContactSignal />
          <div className="contact-side"><ContactForm copy={contact.form} whatsappUrl={await localWhatsappLink()} email={CONTACT_EMAIL} /><WhatsAppDirect /></div>
        </div>
        <SocialHub />
        <div className="footer-grid">
          <div className="footer-brand"><Brand /><p data-reveal="words"><Words text={footer.line} /></p><FooterSocial /></div>
          <nav aria-label={footer.navigation}><SectionLinks names={nav.sections} /></nav>
          <div className="footer-legal">
            <span>{footer.copyright}</span>
            {footer.legal.map(label => <a href="#" key={label}>{label}</a>)}
            <a className="back-top" href="#inicio"><span>{footer.backTop}</span><Icon name="arrow-up" /></a>
          </div>
        </div>
      </div>
    </footer>
    <WhatsAppFloat url={await localWhatsappLink()} copy={{ hint: dict.WhatsApp.hint, tip: dict.WhatsApp.tip, tipPending: dict.WhatsApp.tipPending, spoken: dict.WhatsApp.spoken }} />
  </>;
}
