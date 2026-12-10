"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUp,
  Award,
  BookOpen,
  Briefcase,
  CalendarCheck,
  CheckCircle2,
  Code2,
  Compass,
  Eye,
  GitCompare,
  GraduationCap,
  Layers,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  Users,
  X,
} from "lucide-react";
import type { CourseCategory, PublicCourseListItem } from "@/types/api";
import { CourseCard } from "@/components/public/CourseCard";
import { formatMoney, humanizeEnum } from "@/lib/format";

const ROTATING_KEYWORDS = [
  "AI Systems.",
  "Full-Stack Apps.",
  "Data Pipelines.",
  "Secure Cloud.",
];

const METHODOLOGY = [
  { step: "01", title: "Learn concepts", desc: "Structured, mentor-led sessions covering core fundamentals.", icon: BookOpen },
  { step: "02", title: "Practise with guided tasks", desc: "Hands-on labs and coding exercises after every module.", icon: Terminal },
  { step: "03", title: "Build real-world projects", desc: "Apply skills to production-style capstone applications.", icon: Code2 },
  { step: "04", title: "Receive mentor feedback", desc: "Code reviews and practical guidance from practitioners.", icon: MessageSquare },
  { step: "05", title: "Present your work", desc: "Demonstrate your project portfolio with confidence.", icon: Award },
];

const JOURNEY_STEPS = [
  { title: "Explore Programmes", desc: "Browse curriculum, prerequisites, and INR fees.", icon: Search },
  { title: "Submit Enquiry", desc: "Share your background and learning goals.", icon: Send },
  { title: "Choose Batch", desc: "Pick a weekday or weekend schedule that fits.", icon: CalendarCheck },
  { title: "Learn & Practise", desc: "Attend live sessions and complete guided tasks.", icon: Terminal },
  { title: "Build Projects", desc: "Graduate with a real-world capstone portfolio.", icon: Award },
];

export function HomeInteractiveClient({
  courses,
  categories,
}: {
  courses: PublicCourseListItem[];
  categories: CourseCategory[];
}) {
  const [kwIndex, setKwIndex] = useState(0);
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [quickViewItem, setQuickViewItem] = useState<PublicCourseListItem | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setKwIndex((prev) => (prev + 1) % ROTATING_KEYWORDS.length);
    }, 2600);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 500);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const filteredCourses =
    activeCategory === "all"
      ? courses.slice(0, 6)
      : courses.filter((c) => c.category?.slug === activeCategory).slice(0, 6);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev
    );
  };

  const compareItems = (courses || []).filter((c) => c?.course?.id && compareIds.includes(c.course.id));

  return (
    <MotionConfig reducedMotion="user">
      {/* 1. Dynamic Career-Focused Hero */}
      <section className="relative overflow-hidden border-b border-brand-border bg-brand-navy py-14 text-white sm:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-7"
          >
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Worried About Your IT Career in the{" "}
              <span className="text-[#FFD51A]">AI Era</span>?
              <span className="mt-2 block text-[#FFD51A]">
                Upskill Yourself with In-Demand Skills.
              </span>
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/85 sm:text-lg">
              Technology is changing fast. Build relevant skills in AI, full-stack development, data science and emerging technologies through practical, mentor-guided learning.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <Link href="/courses" className="sw-btn-primary">
                  Explore Programmes
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </motion.div>
              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <Link
                  href="#enquiry-section"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/20"
                >
                  Talk to an Advisor
                </Link>
              </motion.div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="relative lg:col-span-5"
          >
            <div className="overflow-hidden rounded-2xl border border-white/15 bg-white/5 shadow-xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/skillwalk-hero.png"
                alt="SkillWalk — Bridging Talent with Opportunity"
                className="h-auto w-full object-contain"
              />
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Interactive Learning Pathways */}
      <section className="mx-auto max-w-[1400px] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
        <div className="max-w-3xl">
          <h2 className="text-3xl font-extrabold tracking-tight text-brand-navy sm:text-4xl lg:text-[38px]">
            Learning Pathways for Every Stage
          </h2>
          <p className="mt-3 text-base leading-relaxed text-brand-muted sm:text-lg">
            Structured programmes, mentor guidance, and hands-on projects tailored to your career stage.
          </p>
        </div>

        <div className="mt-10 grid gap-7 md:grid-cols-3">
          {[
            {
              title: "For Students",
              icon: GraduationCap,
              href: "/courses?audience=students",
              cta: "Explore Student Programmes",
              points: [
                "Programming foundations",
                "AI and emerging technology",
                "Practical projects",
                "Skill development alongside college",
              ],
            },
            {
              title: "For Graduates",
              icon: Compass,
              href: "/courses?audience=graduates",
              cta: "Explore Graduate Programmes",
              points: [
                "Full-stack development",
                "AI and data skills",
                "Portfolio development",
                "Technical interview preparation",
              ],
            },
            {
              title: "For Professionals",
              icon: Briefcase,
              href: "/courses?audience=professionals",
              cta: "Explore Professional Programmes",
              points: [
                "Technology upskilling",
                "AI integration",
                "Data and cybersecurity",
                "Advanced technical learning",
              ],
            },
          ].map((path) => {
            const Icon = path.icon;
            return (
              <div
                key={path.title}
                className="sw-card group flex h-full flex-col justify-between border border-brand-border p-8 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#335A9E] hover:shadow-[0_10px_28px_-6px_rgba(51,90,158,0.18)] focus-within:border-[#335A9E] focus-within:ring-2 focus-within:ring-[#335A9E]/30 sm:p-9"
              >
                <div>
                  <div className="inline-flex rounded-2xl bg-brand-navy p-3.5 text-brand-yellow transition-transform group-hover:scale-105">
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="mt-6 text-[22px] font-extrabold text-brand-navy">{path.title}</h3>
                  <ul className="mt-4 space-y-3 text-[15px] leading-relaxed text-brand-muted">
                    {path.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-brand-navy/70" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Link
                  href={path.href}
                  className="mt-8 inline-flex items-center gap-2 text-sm font-extrabold text-brand-navy hover:underline"
                >
                  {path.cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Interactive Programme Explorer */}
      <section className="border-y border-brand-border bg-brand-light py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-extrabold text-brand-navy sm:text-3xl">
                Explore Programmes
              </h2>
              <p className="mt-2 text-sm text-brand-muted sm:text-base">
                Filter by domain, quick-view curriculum, or compare up to 3 programmes side-by-side.
              </p>
            </div>
            <Link
              href="/courses"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#011F6B] px-6 py-3 text-sm font-semibold text-white shadow-md transition-all duration-300 hover:-translate-y-1 hover:bg-[#FCB115] hover:text-[#011F6B] hover:shadow-lg"
            >
              View Full Catalogue
              <ArrowRight size={18} />
            </Link>
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveCategory("all")}
              className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                activeCategory === "all"
                  ? "bg-brand-navy text-white"
                  : "border border-brand-border bg-white text-brand-navy hover:bg-slate-50"
              }`}
            >
              All Programmes
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.slug)}
                className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                  activeCategory === cat.slug
                    ? "bg-brand-navy text-white"
                    : "border border-brand-border bg-white text-brand-navy hover:bg-slate-50"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <motion.div layout className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {filteredCourses.map((item) => {
                const isCompared = compareIds.includes(item.course.id);
                return (
                  <motion.div
                    key={item.course.id}
                    layout
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    transition={{ duration: 0.2 }}
                    className="flex flex-col"
                  >
                    <CourseCard item={item} />
                    <div className="mt-2 flex items-center justify-between px-1">
                      <button
                        type="button"
                        onClick={() => setQuickViewItem(item)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-brand-navy hover:underline"
                      >
                        <Eye className="h-3.5 w-3.5" /> Quick View
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCompare(item.course.id)}
                        className={`inline-flex items-center gap-1 text-xs font-bold ${
                          isCompared ? "text-emerald-700" : "text-brand-muted hover:text-brand-navy"
                        }`}
                      >
                        <GitCompare className="h-3.5 w-3.5" />
                        {isCompared ? "Added to Compare" : "Compare"}
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </motion.div>
        </div>
      </section>

      {/* 4. Why SkillWalk (4 Interactive Feature Cards) */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-extrabold text-brand-navy sm:text-3xl">Why SkillWalk</h2>
          <p className="mt-2 text-sm text-brand-muted sm:text-base">
            Built for practical capability, not passive video watching.
          </p>
        </div>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              title: "Industry-Aligned Curriculum",
              desc: "Structured modules covering modern stacks, AI, data, and security.",
              icon: BookOpen,
            },
            {
              title: "Mentor-Led Learning",
              desc: "Direct guidance, code reviews, and doubt resolution from practitioners.",
              icon: Users,
            },
            {
              title: "Hands-On Projects",
              desc: "Every programme culminates in a real-world capstone application.",
              icon: Code2,
            },
            {
              title: "Career-Focused Development",
              desc: "Portfolio-ready work and practical technical readiness.",
              icon: Layers,
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <motion.div
                key={feat.title}
                whileHover={{ y: -3 }}
                className="sw-card p-5 transition-shadow hover:shadow-md"
              >
                <div className="inline-flex rounded-xl bg-brand-navy/5 p-2.5 text-brand-navy">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-3 text-base font-extrabold text-brand-navy">{feat.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-brand-muted">{feat.desc}</p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* 5. Practical Learning Methodology */}
      <section className="bg-brand-navy py-20 text-white lg:py-24">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-[38px]">
              Practical Learning Methodology
            </h2>
            <p className="mt-3 text-base leading-relaxed text-white/80 sm:text-lg">
              A structured five-step cycle focused on building real, demonstrable engineering capability.
            </p>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
            {METHODOLOGY.map((m, idx) => {
              const Icon = m.icon;
              return (
                <motion.div
                  key={m.step}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.3, delay: idx * 0.06 }}
                  whileHover={{ y: -4 }}
                  className="flex h-full flex-col justify-between rounded-2xl border border-white/20 bg-white/10 p-7 transition-colors hover:border-brand-yellow/60 hover:bg-white/15"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-extrabold tracking-wider text-brand-yellow">
                        {m.step}
                      </span>
                      <div className="rounded-xl bg-white/10 p-2.5 text-brand-yellow">
                        <Icon className="h-5 w-5" />
                      </div>
                    </div>
                    <h3 className="mt-5 text-xl font-extrabold leading-snug">{m.title}</h3>
                    <p className="mt-3 text-[15px] leading-relaxed text-white/80">{m.desc}</p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. How It Works – Connected 5-Step Timeline */}
      <section className="border-y border-brand-border bg-[#F5F6FC] py-20 lg:py-24">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <h2 className="text-3xl font-extrabold tracking-tight text-brand-navy sm:text-4xl lg:text-[38px]">
              How It Works
            </h2>
            <p className="mt-3 text-base leading-relaxed text-brand-muted sm:text-lg">
              Your step-by-step journey from exploring programmes to building production-ready projects.
            </p>
          </div>

          <div className="relative mt-12">
            {/* Desktop horizontal connecting line */}
            <div
              className="absolute left-[10%] right-[10%] top-7 hidden h-0.5 bg-brand-border lg:block"
              aria-hidden="true"
            />
            <div className="grid gap-8 lg:grid-cols-5 lg:gap-6">
              {JOURNEY_STEPS.map((j, idx) => {
                const Icon = j.icon;
                const isActive = activeStep === idx;
                return (
                  <button
                    key={j.title}
                    type="button"
                    onClick={() => setActiveStep(idx)}
                    className="group relative flex items-start gap-4 text-left lg:flex-col lg:items-center lg:text-center"
                  >
                    <div
                      className={`relative z-10 flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 transition-all ${
                        isActive
                          ? "border-brand-navy bg-brand-navy text-brand-yellow shadow-md"
                          : "border-brand-border bg-white text-brand-navy group-hover:border-brand-navy"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-brand-yellow text-xs font-extrabold text-brand-navy shadow-xs">
                        {idx + 1}
                      </span>
                    </div>
                    <div className="lg:mt-4">
                      <h3 className="text-lg font-extrabold text-brand-navy">{j.title}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-brand-muted">{j.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Quick View Modal */}
      <AnimatePresence>
        {quickViewItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setQuickViewItem(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-brand-muted">
                    {quickViewItem.category?.name || humanizeEnum(quickViewItem.course.offering_type)}
                  </span>
                  <h3 className="mt-1 text-xl font-extrabold text-brand-navy">
                    {quickViewItem.course.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setQuickViewItem(null)}
                  className="rounded-lg p-1 text-brand-muted hover:bg-slate-100"
                  aria-label="Close quick view"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="mt-3 text-sm text-brand-muted">
                {quickViewItem.course.short_description}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-brand-light p-3 text-xs">
                <div>
                  <span className="font-bold text-brand-muted">Duration:</span>{" "}
                  <span className="font-semibold text-brand-navy">{quickViewItem.course.duration_label}</span>
                </div>
                <div>
                  <span className="font-bold text-brand-muted">Mode:</span>{" "}
                  <span className="font-semibold text-brand-navy">{humanizeEnum(quickViewItem.course.learning_mode)}</span>
                </div>
                <div>
                  <span className="font-bold text-brand-muted">Level:</span>{" "}
                  <span className="font-semibold text-brand-navy">{humanizeEnum(quickViewItem.course.level)}</span>
                </div>
                <div>
                  <span className="font-bold text-brand-muted">Fee:</span>{" "}
                  <span className="font-semibold text-brand-navy">
                    {formatMoney(quickViewItem.pricing.final_payable, quickViewItem.pricing.currency)}
                  </span>
                </div>
              </div>
              {quickViewItem.course.learning_outcomes?.length > 0 && (
                <ul className="mt-4 space-y-1.5 text-xs text-brand-ink">
                  {quickViewItem.course.learning_outcomes.slice(0, 4).map((o) => (
                    <li key={o} className="flex items-start gap-1.5">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{o}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickViewItem(null)}
                  className="sw-btn-secondary"
                >
                  Close
                </button>
                <Link href={`/courses/${quickViewItem.course.slug}`} className="sw-btn-primary">
                  View Full Programme <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Compare Bar */}
      {compareItems.length > 0 && (
        <div className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full border border-brand-border bg-brand-navy px-5 py-2.5 text-white shadow-xl">
          <span className="text-xs font-bold">{compareItems.length} selected to compare</span>
          <button
            type="button"
            onClick={() => setShowCompareModal(true)}
            className="rounded-full bg-brand-yellow px-3 py-1 text-xs font-extrabold text-brand-navy"
          >
            Compare
          </button>
          <button
            type="button"
            onClick={() => setCompareIds([])}
            className="text-xs text-white/75 hover:text-white"
          >
            Clear
          </button>
        </div>
      )}

      {/* Compare Modal */}
      {showCompareModal && compareItems.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowCompareModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl overflow-x-auto rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-brand-navy">Compare Programmes</h3>
              <button type="button" onClick={() => setShowCompareModal(false)} aria-label="Close compare">
                <X className="h-5 w-5 text-brand-muted" />
              </button>
            </div>
            <table className="mt-4 w-full text-left text-xs">
              <thead>
                <tr className="border-b border-brand-border">
                  <th className="py-2 pr-4 font-bold text-brand-muted">Feature</th>
                  {compareItems.map((i) => (
                    <th key={i.course.id} className="py-2 pr-4 font-extrabold text-brand-navy">
                      {i.course.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                <tr>
                  <td className="py-2.5 pr-4 font-bold text-brand-muted">Category</td>
                  {compareItems.map((i) => (
                    <td key={i.course.id} className="py-2.5 pr-4">{i.category?.name || "—"}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-bold text-brand-muted">Duration</td>
                  {compareItems.map((i) => (
                    <td key={i.course.id} className="py-2.5 pr-4">{i.course.duration_label}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-bold text-brand-muted">Level</td>
                  {compareItems.map((i) => (
                    <td key={i.course.id} className="py-2.5 pr-4">{humanizeEnum(i.course.level)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-bold text-brand-muted">Mode</td>
                  {compareItems.map((i) => (
                    <td key={i.course.id} className="py-2.5 pr-4">{humanizeEnum(i.course.learning_mode)}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-bold text-brand-muted">Fee</td>
                  {compareItems.map((i) => (
                    <td key={i.course.id} className="py-2.5 pr-4 font-bold text-brand-navy">
                      {formatMoney(i.pricing.final_payable, i.pricing.currency)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Back to Top */}
      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Back to top"
          className="fixed bottom-5 right-5 z-40 rounded-full bg-brand-navy p-3 text-brand-yellow shadow-lg transition hover:scale-105"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      )}
    </MotionConfig>
  );
}
