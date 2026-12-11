import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Headphones,
  HeartHandshake,
  IndianRupee,
  Languages,
  LockKeyhole,
  ShieldCheck,
  Star,
  UserCheck,
} from 'lucide-react';

export const metadata: Metadata = {
  title: 'How Venterr Works — Public Walkthrough',
  description:
    'A simple, no-sign-in walkthrough of the Venterr user, listener, and operations journey using only invented examples.',
};

const journeySteps = [
  {
    number: '01',
    title: 'Choose what you need',
    body: 'Pick one topic and a preferred language. There is no long intake form or personal story to type.',
    Icon: Languages,
  },
  {
    number: '02',
    title: 'Confirm the boundaries',
    body: 'The service is for adults, uses trained human listeners, and is not therapy or emergency care.',
    Icon: ShieldCheck,
  },
  {
    number: '03',
    title: 'Sign in and pay securely',
    body: 'The real journey uses phone verification and provider-confirmed payment before a session begins.',
    Icon: IndianRupee,
  },
  {
    number: '04',
    title: 'Enter the waiting queue',
    body: 'The request waits for an eligible, available listener who matches the language and topic.',
    Icon: Clock3,
  },
  {
    number: '05',
    title: 'A trained listener accepts',
    body: 'The listener sees a pseudonymous alias, topic, language, and session length—not a phone number or email.',
    Icon: UserCheck,
  },
  {
    number: '06',
    title: 'Talk over private audio',
    body: 'The two adults join one short-lived browser audio room. Venterr does not record audio or create transcripts.',
    Icon: Headphones,
  },
  {
    number: '07',
    title: 'Finish and rate',
    body: 'The user can rate the experience, choose structured feedback, block the listener, or talk again later.',
    Icon: Star,
  },
  {
    number: '08',
    title: 'Counselling is optional',
    body: 'If the user wants more than listening, they can choose to view qualified counsellor options and book separately.',
    Icon: CalendarDays,
  },
] as const;

const sampleEvents = [
  'Payment confirmed by provider',
  'Support request placed in queue',
  'Eligible listener reserved and accepted',
  'Private audio room opened for two people',
  'Session completed and rating saved',
] as const;

export default function HowItWorksPage() {
  return (
    <div data-testid="public-walkthrough" className="pb-12 pt-4 sm:pt-8">
      <section className="overflow-hidden rounded-[2rem] border border-emerald-100 bg-[#fffdf7] px-5 py-9 shadow-sm sm:px-10 sm:py-12">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">
            <LockKeyhole className="h-3.5 w-3.5" aria-hidden="true" />
            Public walkthrough · no sign-in required
          </span>
          <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl">
            See the whole Venterr journey
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
            A plain-English tour for family and friends. Everything shown here
            is an invented example—no account, payment, private record, or real
            session is used.
          </p>
          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <a
              href="#journey"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2"
            >
              Walk through the steps
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
            <Link
              href="/"
              className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-700 transition hover:-translate-y-0.5 hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2"
            >
              Open the real starting page
            </Link>
          </div>
        </div>

        <figure className="mt-10">
          <div className="overflow-hidden rounded-3xl border border-amber-100 bg-white shadow-[0_22px_70px_-42px_rgba(15,118,110,0.55)]">
            <Image
              src="/images/venterr-talk-now-journey.png"
              alt="Illustrated progression from choosing a topic, to secure payment, to a trained listener match, to a private browser audio conversation"
              width={1672}
              height={941}
              priority
              sizes="(max-width: 1024px) 100vw, 960px"
              className="h-auto w-full"
            />
          </div>
          <figcaption className="mt-3 text-center text-sm leading-6 text-slate-500">
            Choose → pay → match → talk privately. The listener never needs the
            user&apos;s phone number.
          </figcaption>
        </figure>
      </section>

      <section
        id="journey"
        aria-labelledby="journey-heading"
        className="scroll-mt-28 py-14 sm:py-16"
      >
        <div className="max-w-2xl">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-emerald-700">
            The user journey
          </p>
          <h2
            id="journey-heading"
            className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950"
          >
            One calm step at a time
          </h2>
          <p className="mt-3 text-base leading-7 text-slate-600">
            The real service protects each transition. This tour keeps all eight
            stages visible on one page so nobody has to create an account just
            to understand the product.
          </p>
        </div>

        <ol className="mt-8 grid gap-4 sm:grid-cols-2">
          {journeySteps.map(({ number, title, body, Icon }) => (
            <li
              key={number}
              className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md"
            >
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 transition group-hover:bg-emerald-100">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-extrabold tracking-[0.2em] text-amber-600">
                    STEP {number}
                  </p>
                  <h3 className="mt-1 text-lg font-bold text-slate-900">
                    {title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {body}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section
        aria-labelledby="views-heading"
        className="rounded-[2rem] bg-slate-900 px-5 py-10 text-white sm:px-10 sm:py-12"
      >
        <div className="max-w-2xl">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-emerald-300">
            Three protected views
          </p>
          <h2
            id="views-heading"
            className="mt-2 text-3xl font-extrabold tracking-tight"
          >
            Everyone sees only what they need
          </h2>
        </div>

        <div className="mt-8 grid gap-7 md:grid-cols-3">
          <article>
            <HeartHandshake
              className="h-7 w-7 text-amber-300"
              aria-hidden="true"
            />
            <h3 className="mt-4 text-lg font-bold">The user sees</h3>
            <p className="mt-2 text-sm leading-6 text-slate-300">
              Queue progress, a listener alias, the private call, session timer,
              rating, and optional next steps.
            </p>
          </article>
          <article>
            <Headphones className="h-7 w-7 text-amber-300" aria-hidden="true" />
            <h3 className="mt-4 text-lg font-bold">The listener sees</h3>
            <p className="mt-2 text-sm leading-6 text-slate-300">
              A pseudonymous alias, topic, language, and duration—never the
              user&apos;s phone number, email, or payment details.
            </p>
          </article>
          <article>
            <ShieldCheck
              className="h-7 w-7 text-amber-300"
              aria-hidden="true"
            />
            <h3 className="mt-4 text-lg font-bold">Operations sees</h3>
            <p className="mt-2 text-sm leading-6 text-slate-300">
              Only role-appropriate status, timing, refund, and safety events.
              There is no audio recording or transcript to inspect.
            </p>
          </article>
        </div>
      </section>

      <section aria-labelledby="operations-heading" className="py-14 sm:py-16">
        <div className="grid items-start gap-8 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-emerald-700">
              Behind the scenes
            </p>
            <h2
              id="operations-heading"
              className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950"
            >
              What the protected operations team sees
            </h2>
            <p className="mt-3 text-base leading-7 text-slate-600">
              This sample status trail explains the admin side without exposing
              an admin account. Real staff use individual accounts, role checks,
              MFA, and an audit trail—never a shared password.
            </p>
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
              <strong>Sample only:</strong> the events beside this note are
              invented and do not connect to the database or any live person.
            </div>
          </div>

          <div
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            aria-label="Sample operations timeline"
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Sample journey status
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  No live data · no personal details
                </p>
              </div>
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                Completed
              </span>
            </div>
            <ol className="divide-y divide-slate-100 px-5">
              {sampleEvents.map((event, index) => (
                <li key={event} className="flex items-center gap-3 py-4">
                  <CheckCircle2
                    className="h-5 w-5 shrink-0 text-emerald-600"
                    aria-hidden="true"
                  />
                  <span className="text-sm font-medium text-slate-700">
                    {event}
                  </span>
                  <span className="ml-auto text-xs font-bold text-slate-400">
                    {index + 1}/5
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="after-heading"
        className="overflow-hidden rounded-[2rem] border border-amber-100 bg-[#fffdf7] p-5 sm:p-8"
      >
        <div className="grid items-center gap-7 lg:grid-cols-[1.25fr_0.75fr]">
          <figure className="overflow-hidden rounded-3xl border border-amber-100 bg-white">
            <Image
              src="/images/venterr-after-session-journey.png"
              alt="Illustrated progression from finishing a listening session, to rating it, to choosing either another listener or an optional counsellor appointment, with privacy and no-recording symbols"
              width={1672}
              height={941}
              sizes="(max-width: 1024px) 100vw, 620px"
              className="h-auto w-full"
            />
          </figure>
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-emerald-700">
              After the conversation
            </p>
            <h2
              id="after-heading"
              className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950"
            >
              The user stays in control
            </h2>
            <p className="mt-3 text-base leading-7 text-slate-600">
              They can rate the listener, talk again another day, or choose
              qualified counselling. Nothing automatically turns a listening
              session into treatment.
            </p>
            <ul className="mt-5 space-y-3 text-sm text-slate-700">
              <li className="flex gap-3">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />{' '}
                No audio recording or transcript
              </li>
              <li className="flex gap-3">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />{' '}
                Counselling is a separate, optional choice
              </li>
              <li className="flex gap-3">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />{' '}
                Crisis resources remain available without payment
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-3xl py-14 text-center sm:py-16">
        <p className="text-sm font-bold uppercase tracking-[0.18em] text-emerald-700">
          The important distinction
        </p>
        <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950">
          The tour is public. The service is private.
        </h2>
        <p className="mt-4 text-base leading-7 text-slate-600">
          Anyone can understand the workflow here without logging in. Starting a
          real support request still requires adult confirmation, sign-in, and
          payment verification; protected staff tools still require the correct
          role and MFA.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2"
          >
            Visit the starting page
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/crisis"
            className="inline-flex items-center justify-center rounded-xl border border-amber-300 bg-amber-50 px-5 py-3 text-sm font-bold text-amber-900 transition hover:-translate-y-0.5 hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2"
          >
            View crisis resources
          </Link>
        </div>
      </section>
    </div>
  );
}
