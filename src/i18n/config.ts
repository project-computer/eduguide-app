import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// Thai-only locale resources ported from the EduGuide web client
// (eduguide/client/src/infra/i18n/locales), plus the mobile-only namespaces.
import thAnswering from './locales/th/answering.json';
import thApp from './locales/th/app.json';
import thAssignments from './locales/th/assignments.json';
import thChapter from './locales/th/chapter.json';
import thCommon from './locales/th/common.json';
import thCourseCard from './locales/th/course-card.json';
import thCourseCatalog from './locales/th/course-catalog.json';
import thCourseDashboard from './locales/th/course-dashboard.json';
import thExam from './locales/th/exam.json';
import thExamResultSection from './locales/th/exam-result-section.json';
import thHome from './locales/th/home.json';
import thHomework from './locales/th/homework.json';
import thHomeworkSet from './locales/th/homeworkSet.json';
import thMobileAccount from './locales/th/mobileAccount.json';
import thMobileDrawing from './locales/th/mobileDrawing.json';
import thMobileExam from './locales/th/mobileExam.json';
import thMobileLearn from './locales/th/mobileLearn.json';
import thNotifications from './locales/th/notifications.json';
import thProfile from './locales/th/profile.json';
import thProgress from './locales/th/progress.json';
import thQuiz from './locales/th/quiz.json';
import thQuizPages from './locales/th/quizPages.json';
import thSearch from './locales/th/search.json';
import thSolutions from './locales/th/solutions.json';
import thSubExamHistory from './locales/th/sub-exam-history.json';

const resources = {
  th: {
    answering: thAnswering,
    app: thApp,
    assignments: thAssignments,
    chapter: thChapter,
    common: thCommon,
    courseCard: thCourseCard,
    courseCatalog: thCourseCatalog,
    courseDashboard: thCourseDashboard,
    exam: thExam,
    examResultSection: thExamResultSection,
    home: thHome,
    homework: thHomework,
    homeworkSet: thHomeworkSet,
    mobileAccount: thMobileAccount,
    mobileDrawing: thMobileDrawing,
    mobileExam: thMobileExam,
    mobileLearn: thMobileLearn,
    notifications: thNotifications,
    profile: thProfile,
    progress: thProgress,
    quiz: thQuiz,
    quizPages: thQuizPages,
    search: thSearch,
    solutions: thSolutions,
    subExamHistory: thSubExamHistory,
  },
};

i18n.use(initReactI18next).init({
  resources,
  lng: 'th',
  fallbackLng: 'th',
  defaultNS: 'common',
  interpolation: {
    escapeValue: false,
  },
  supportedLngs: ['th'],
  initAsync: false,
});

export default i18n;
