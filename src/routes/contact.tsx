import { ArrowUpRight, EnvelopeSimple, MapPin, Phone } from "@phosphor-icons/react";
import { createFileRoute } from "@tanstack/react-router";
import { motion } from "motion/react";
import { useState, type FormEvent } from "react";

import { helixScene } from "@/components/scene/helix";
import { SceneCanvas } from "@/components/scene/SceneCanvas";
import { EASE, FadeUp, RevealText, introDelay } from "@/components/site/motion";
import { CALL, company, home, imprint, pageHead } from "@/content/site";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/contact")({
  head: () => pageHead({ title: `${CALL} | AKAHELIX`, description: home.call.text }, "/contact"),
  component: ContactPage,
});

const interests = [
  ...home.stages.goals.map((g) => g.label),
  ...imprint.top.jumps.map((j) => j.label),
];

function Field({
  label,
  name,
  type = "text",
  required,
  textarea,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  textarea?: boolean;
}) {
  const cls =
    "peer w-full border-0 border-b border-border bg-transparent pb-3 pt-7 text-lg tracking-[-0.01em] outline-none transition-colors placeholder:text-transparent focus:border-blue";
  return (
    <label className="group relative block">
      {textarea ? (
        <textarea
          name={name}
          required={required}
          rows={4}
          placeholder={label}
          className={cn(cls, "resize-none pt-11 sm:pt-7")}
        />
      ) : (
        <input name={name} type={type} required={required} placeholder={label} className={cls} />
      )}
      <span className="label-mono pointer-events-none absolute left-0 top-1 text-muted-foreground transition-colors peer-focus:text-foreground">
        {label}
        {required && " *"}
      </span>
      <span className="pointer-events-none absolute bottom-0 left-0 h-px w-full origin-left scale-x-0 bg-blue transition-transform duration-700 ease-out-expo peer-focus:scale-x-100" />
    </label>
  );
}

function ContactPage() {
  const [picked, setPicked] = useState<string[]>([]);
  const [sent, setSent] = useState(false);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const subject = `${CALL}: ${get("organization") || get("name")}`;
    const body = [
      `Name: ${get("name")}`,
      `Email: ${get("email")}`,
      `Organization: ${get("organization")}`,
      `Interested in: ${picked.join("; ") || "not chosen"}`,
      "",
      "What we test today, and what we want to test next:",
      get("message"),
    ].join("\n");
    window.location.href = `mailto:${company.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setSent(true);
  }

  return (
    <section className="container-x pb-24 pt-[5.25rem] md:pb-36 md:pt-[6.25rem]">
      <div className="contact-desk">
        <div className="contact-call">
          <SceneCanvas
            className="absolute inset-0"
            make={() => helixScene({ wide: [2.6, -1.4, -2], narrow: [1.5, -5.4, -4] })}
          />
          <div className="relative">
            <FadeUp onMount delay={introDelay(0)} y={10}>
              <p className="label-mono mb-8">Contact</p>
            </FadeUp>
            <div>
              <RevealText
                as="h1"
                onMount
                delay={introDelay(0.05)}
                text={CALL}
                className="display-xl max-w-[9ch]"
              />
              <FadeUp onMount delay={introDelay(0.45)}>
                <p className="lede mt-8 max-w-[36ch]">{home.call.text}</p>
              </FadeUp>
              <FadeUp onMount delay={introDelay(0.55)} className="contact-ways mt-12 space-y-5">
                <a href={`mailto:${company.email}`} className="group flex items-center gap-4">
                  <EnvelopeSimple weight="light" className="size-5" />
                  <span className="link-draw text-lg">{company.email}</span>
                </a>
                <a href={company.phoneHref} className="group flex items-center gap-4">
                  <Phone weight="light" className="size-5" />
                  <span className="link-draw text-lg">{company.phone}</span>
                </a>
                <p className="flex items-center gap-4">
                  <MapPin weight="light" className="size-5" />
                  <span className="text-lg">
                    {company.legal} · {company.city}
                  </span>
                </p>
              </FadeUp>
            </div>
          </div>
        </div>

        <FadeUp onMount delay={introDelay(0.35)} className="self-center lg:py-10">
          <form onSubmit={onSubmit} className="space-y-8">
            <div className="grid gap-8 md:grid-cols-2">
              <Field label="Your name" name="name" required />
              <Field label="Email" name="email" type="email" required />
            </div>
            <Field label="Organization or laboratory" name="organization" />

            <fieldset>
              <legend className="label-mono mb-4 text-muted-foreground">
                What are you planning?
              </legend>
              <div className="flex flex-wrap gap-2">
                {interests.map((it) => {
                  const on = picked.includes(it);
                  return (
                    <button
                      key={it}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setPicked((p) => (on ? p.filter((x) => x !== it) : [...p, it]))
                      }
                      className={cn(
                        "min-h-11 rounded-full border px-4 py-2 text-left text-[0.875rem] transition-all duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        on
                          ? "border-blue bg-blue text-on-blue"
                          : "border-border hover:border-foreground",
                      )}
                    >
                      {it}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <Field
              label="What you test today, and what you want to test next"
              name="message"
              textarea
              required
            />

            <div className="flex flex-wrap items-center justify-between gap-6 pt-4">
              <p className="label-mono max-w-[34ch] text-muted-foreground">
                Opens your email app with the details filled in. Please do not send patient
                information.
              </p>
              <button
                type="submit"
                className="group/cta inline-flex h-14 items-center gap-3 rounded-full bg-blue pl-7 pr-2 text-base font-medium text-on-blue transition-colors duration-500 hover:bg-blue-deep"
              >
                Send request
                <span className="relative flex size-9 items-center justify-center overflow-hidden rounded-full bg-on-blue text-blue">
                  <ArrowUpRight className="size-4 transition-transform duration-500 ease-out-expo group-hover/cta:-translate-y-5 group-hover/cta:translate-x-5" />
                  <ArrowUpRight className="absolute size-4 -translate-x-5 translate-y-5 transition-transform duration-500 ease-out-expo group-hover/cta:translate-x-0 group-hover/cta:translate-y-0" />
                </span>
              </button>
            </div>
            {sent && (
              <motion.p
                role="status"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, ease: EASE }}
                className="border-l-2 border-blue pl-4 text-[0.9375rem]"
              >
                Your email app should now be open with the request ready to send. If it didn't open,
                write to{" "}
                <a className="underline" href={`mailto:${company.email}`}>
                  {company.email}
                </a>
                .
              </motion.p>
            )}
          </form>
        </FadeUp>
      </div>
    </section>
  );
}
