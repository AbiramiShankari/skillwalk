import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publicService } from "@/services/public.service";
import { CourseDetailClient } from "@/features/public/CourseDetailClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const detail = await publicService.getCourse(slug);
  if (!detail) {
    return { title: "Course Not Found" };
  }
  return {
    title: detail.course.seo_title || detail.course.name,
    description: detail.course.seo_description || detail.course.short_description,
  };
}

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const detail = await publicService.getCourse(slug);
  if (!detail) {
    notFound();
  }
  return <CourseDetailClient detail={detail} />;
}
