"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { projectTypeIds } from "@/content/site";
import type { Dictionary } from "@/i18n/dictionary";
import Icon from "./Icon";

export type FormCopy = Dictionary["Contact"]["form"];
type Field = keyof FormCopy["fields"];
type Errors = Partial<Record<Field, string>>;
const subscribe = () => () => {};
const browserSnapshot = () => true;
const serverSnapshot = () => false;

export default function ContactForm({ copy }: { copy: FormCopy }) {
  const hydrated = useSyncExternalStore(subscribe, browserSnapshot, serverSnapshot);
  const [errors, setErrors] = useState<Errors>({});
  const [confirmed, setConfirmed] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const get = (field: Field) => String(data.get(field) ?? "").trim();
    const next: Errors = {};
    if (!get("name")) next.name = copy.errors.name;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(get("email"))) next.email = copy.errors.email;
    if (!projectTypeIds.some(id => id === get("type"))) next.type = copy.errors.type;
    if (!get("message")) next.message = copy.errors.message;
    const first = Object.keys(next)[0];
    setErrors(next);
    setConfirmed(!first);
    if (first) (form.elements.namedItem(first) as HTMLElement | null)?.focus();
  }

  return (
    <form className="contact-form" noValidate onSubmit={submit} onChange={() => setConfirmed(false)}>
      <fieldset disabled={!hydrated}>
        {(Object.entries(copy.fields) as [Field, string][]).map(([name, label]) => {
          const props = {
            name, id: `field-${name}`, required: name !== "company",
            "aria-invalid": Boolean(errors[name]), "aria-describedby": `error-${name}`,
          };
          return <div className={name === "message" ? "field field-wide" : "field"} key={name}>
            <label htmlFor={props.id}>{label}</label>
            {name === "message" ? <textarea {...props} rows={4} maxLength={5000} /> :
              name === "type" ? <select {...props} defaultValue=""><option value="">{copy.select}</option>{projectTypeIds.map(id => <option key={id} value={id}>{copy.types[id]}</option>)}</select> :
              <input {...props} type={name === "email" ? "email" : "text"} autoComplete={name === "company" ? "organization" : name} maxLength={254} />}
            <p className="field-error" id={`error-${name}`} aria-live="polite">{errors[name]}</p>
          </div>;
        })}
        <button className="button primary" data-magnetic type="submit"><span>{copy.send}</span><Icon name="arrow-up-right" /></button>
      </fieldset>
      <p role="status" className="form-status">{confirmed && copy.confirmed}</p>
    </form>
  );
}
