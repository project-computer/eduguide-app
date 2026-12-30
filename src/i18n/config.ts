import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// Locale resources ported from the EduGuide web client
// (eduguide/client/src/infra/i18n). The product is Thai-only at the moment:
// English resources stay loaded so any code referencing them won't crash, but
// the active language is forced to Thai.
import enCommon from './locales/en/common.json';
import enAnalytics from './locales/en/analytics.json';
import enAnswering from './locales/en/answering.json';
import enAnswerVideoMenu from './locales/en/answer-video-menu.json';
import enApp from './locales/en/app.json';
import enAppNav from './locales/en/appNav.json';
import enAssignments from './locales/en/assignments.json';
import enChapter from './locales/en/chapter.json';
import enContactCard from './locales/en/contact-card.json';
import enCourseCard from './locales/en/course-card.json';
import enCourseCatalog from './locales/en/course-catalog.json';
import enCourseCheckpoint from './locales/en/course-checkpoint.json';
import enCourseDashboard from './locales/en/course-dashboard.json';
import enCourseHome from './locales/en/course-home.json';
import enCourseNav from './locales/en/course-nav.json';
import enCourseSidebar from './locales/en/course-sidebar.json';
import enCourseStars from './locales/en/course-stars.json';
import enCourseTable from './locales/en/course-table.json';
import enExam from './locales/en/exam.json';
import enExamCard from './locales/en/exam-card.json';
import enExamHistory from './locales/en/exam-history.json';
import enExamIntro from './locales/en/exam-intro.json';
import enExamResultSection from './locales/en/exam-result-section.json';
import enExamTable from './locales/en/exam-table.json';
import enFeaturePreview from './locales/en/featurePreview.json';
import enFileUploadCard from './locales/en/file-upload-card.json';
import enGrading from './locales/en/grading.json';
import enHome from './locales/en/home.json';
import enHomework from './locales/en/homework.json';
import enHomeworkSet from './locales/en/homeworkSet.json';
import enManageCourse from './locales/en/manage-course.json';
import enMaterialDownloadSection from './locales/en/material-download-section.json';
import enNextBar from './locales/en/next-bar.json';
import enNotifications from './locales/en/notifications.json';
import enProfile from './locales/en/profile.json';
import enProgress from './locales/en/progress.json';
import enPwa from './locales/en/pwa.json';
import enQuiz from './locales/en/quiz.json';
import enQuizPages from './locales/en/quizPages.json';
import enSearch from './locales/en/search.json';
import enSolutions from './locales/en/solutions.json';
import enStudentSidebar from './locales/en/studentSidebar.json';
import enSubExamHistory from './locales/en/sub-exam-history.json';
import enSubexamTable from './locales/en/subexam-table.json';
import enTabs from './locales/en/tabs.json';
import enTeacher from './locales/en/teacher.json';
import enToast from './locales/en/toast.json';
import enUnderstanding from './locales/en/understanding.json';
import enVideoPlayer from './locales/en/video-player.json';
import enMobileDrawing from './locales/en/mobileDrawing.json';
import enMobileExam from './locales/en/mobileExam.json';
import enMobileLearn from './locales/en/mobileLearn.json';
import enMobileAccount from './locales/en/mobileAccount.json';
import thMobileDrawing from './locales/th/mobileDrawing.json';
import thMobileExam from './locales/th/mobileExam.json';
import thMobileLearn from './locales/th/mobileLearn.json';
import thMobileAccount from './locales/th/mobileAccount.json';
import thCommon from './locales/th/common.json';
import thAnalytics from './locales/th/analytics.json';
import thAnswering from './locales/th/answering.json';
import thAnswerVideoMenu from './locales/th/answer-video-menu.json';
import thApp from './locales/th/app.json';
import thAppNav from './locales/th/appNav.json';
import thAssignments from './locales/th/assignments.json';
import thChapter from './locales/th/chapter.json';
import thContactCard from './locales/th/contact-card.json';
import thCourseCard from './locales/th/course-card.json';
import thCourseCatalog from './locales/th/course-catalog.json';
import thCourseCheckpoint from './locales/th/course-checkpoint.json';
import thCourseDashboard from './locales/th/course-dashboard.json';
import thCourseHome from './locales/th/course-home.json';
import thCourseNav from './locales/th/course-nav.json';
import thCourseSidebar from './locales/th/course-sidebar.json';
import thCourseStars from './locales/th/course-stars.json';
import thCourseTable from './locales/th/course-table.json';
import thExam from './locales/th/exam.json';
import thExamCard from './locales/th/exam-card.json';
import thExamHistory from './locales/th/exam-history.json';
import thExamIntro from './locales/th/exam-intro.json';
import thExamResultSection from './locales/th/exam-result-section.json';
import thExamTable from './locales/th/exam-table.json';
import thFeaturePreview from './locales/th/featurePreview.json';
import thFileUploadCard from './locales/th/file-upload-card.json';
import thGrading from './locales/th/grading.json';
import thHome from './locales/th/home.json';
import thHomework from './locales/th/homework.json';
import thHomeworkSet from './locales/th/homeworkSet.json';
import thManageCourse from './locales/th/manage-course.json';
import thMaterialDownloadSection from './locales/th/material-download-section.json';
import thNextBar from './locales/th/next-bar.json';
import thNotifications from './locales/th/notifications.json';
import thProfile from './locales/th/profile.json';
import thProgress from './locales/th/progress.json';
import thPwa from './locales/th/pwa.json';
import thQuiz from './locales/th/quiz.json';
import thQuizPages from './locales/th/quizPages.json';
import thSearch from './locales/th/search.json';
import thSolutions from './locales/th/solutions.json';
import thStudentSidebar from './locales/th/studentSidebar.json';
import thSubExamHistory from './locales/th/sub-exam-history.json';
import thSubexamTable from './locales/th/subexam-table.json';
import thTabs from './locales/th/tabs.json';
import thTeacher from './locales/th/teacher.json';
import thToast from './locales/th/toast.json';
import thUnderstanding from './locales/th/understanding.json';
import thVideoPlayer from './locales/th/video-player.json';

const resources = {
  en: {
    common: enCommon,
    mobileDrawing: enMobileDrawing,
    mobileExam: enMobileExam,
    mobileLearn: enMobileLearn,
    mobileAccount: enMobileAccount,
    analytics: enAnalytics,
    answering: enAnswering,
    answerVideoMenu: enAnswerVideoMenu,
    app: enApp,
    appNav: enAppNav,
    assignments: enAssignments,
    chapter: enChapter,
    contactCard: enContactCard,
    courseCard: enCourseCard,
    courseCatalog: enCourseCatalog,
    courseCheckpoint: enCourseCheckpoint,
    courseDashboard: enCourseDashboard,
    courseHome: enCourseHome,
    courseNav: enCourseNav,
    courseSidebar: enCourseSidebar,
    courseStars: enCourseStars,
    courseTable: enCourseTable,
    exam: enExam,
    examCard: enExamCard,
    examHistory: enExamHistory,
    examIntro: enExamIntro,
    examResultSection: enExamResultSection,
    examTable: enExamTable,
    featurePreview: enFeaturePreview,
    fileUploadCard: enFileUploadCard,
    grading: enGrading,
    home: enHome,
    homework: enHomework,
    homeworkSet: enHomeworkSet,
    manageCourse: enManageCourse,
    materialDownloadSection: enMaterialDownloadSection,
    nextBar: enNextBar,
    notifications: enNotifications,
    profile: enProfile,
    progress: enProgress,
    pwa: enPwa,
    quiz: enQuiz,
    quizPages: enQuizPages,
    search: enSearch,
    solutions: enSolutions,
    studentSidebar: enStudentSidebar,
    subExamHistory: enSubExamHistory,
    subexamTable: enSubexamTable,
    tabs: enTabs,
    teacher: enTeacher,
    toast: enToast,
    understanding: enUnderstanding,
    videoPlayer: enVideoPlayer,
  },
  th: {
    common: thCommon,
    mobileDrawing: thMobileDrawing,
    mobileExam: thMobileExam,
    mobileLearn: thMobileLearn,
    mobileAccount: thMobileAccount,
    analytics: thAnalytics,
    answering: thAnswering,
    answerVideoMenu: thAnswerVideoMenu,
    app: thApp,
    appNav: thAppNav,
    assignments: thAssignments,
    chapter: thChapter,
    contactCard: thContactCard,
    courseCard: thCourseCard,
    courseCatalog: thCourseCatalog,
    courseCheckpoint: thCourseCheckpoint,
    courseDashboard: thCourseDashboard,
    courseHome: thCourseHome,
    courseNav: thCourseNav,
    courseSidebar: thCourseSidebar,
    courseStars: thCourseStars,
    courseTable: thCourseTable,
    exam: thExam,
    examCard: thExamCard,
    examHistory: thExamHistory,
    examIntro: thExamIntro,
    examResultSection: thExamResultSection,
    examTable: thExamTable,
    featurePreview: thFeaturePreview,
    fileUploadCard: thFileUploadCard,
    grading: thGrading,
    home: thHome,
    homework: thHomework,
    homeworkSet: thHomeworkSet,
    manageCourse: thManageCourse,
    materialDownloadSection: thMaterialDownloadSection,
    nextBar: thNextBar,
    notifications: thNotifications,
    profile: thProfile,
    progress: thProgress,
    pwa: thPwa,
    quiz: thQuiz,
    quizPages: thQuizPages,
    search: thSearch,
    solutions: thSolutions,
    studentSidebar: thStudentSidebar,
    subExamHistory: thSubExamHistory,
    subexamTable: thSubexamTable,
    tabs: thTabs,
    teacher: thTeacher,
    toast: thToast,
    understanding: thUnderstanding,
    videoPlayer: thVideoPlayer,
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

export const changeLanguage = (lang: string) => {
  void i18n.changeLanguage(lang);
};

export default i18n;
