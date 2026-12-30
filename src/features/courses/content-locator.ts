import type { CourseStructure, LocatedContent } from './models';

/** Finds a module content (lesson or quiz) by its moduleContent id. */
export const findContent = (
  structure: CourseStructure,
  contentId: string,
): LocatedContent | undefined => {
  for (const module of structure.modules) {
    const content = module.contents.find((item) => item.id === contentId);
    if (content !== undefined) return { module, content };
  }
  return undefined;
};

/** Content types the lesson screen can render. */
export const isLessonLike = (type: string): boolean => type === 'info' || type === 'video';

export const isAssessmentLike = (type: string): boolean =>
  type === 'quiz' || type === 'exam' || type === 'subquiz';
