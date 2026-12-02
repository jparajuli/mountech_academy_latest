// Course API handlers, grouped by area. Routes import from here.
export {
  getEnrollments,
  enroll,
  complete,
  certificateDownload,
  getRatings,
  submitRating,
} from "./enrollmentController.js";
export {
  getSyllabus,
  listCourses,
  listAdminCourses,
  updateSharedSyllabus,
  updateCourse,
  toggleCourseLock,
  createCourse,
} from "./catalogController.js";
export {
  createLiveSession,
  listLiveSessions,
  joinLiveSession,
  getJaasToken,
} from "./liveSessionController.js";
export {
  getCourseExamsForStudent,
  getChapterAccessStatus,
  getCourseLessonsForStudent,
  startStudentExam,
  submitStudentExamResponse,
  getLessonProblems,
  getLessonDetail,
  updateLessonConfig,
} from "./learningController.js";
export {
  getLessonDocumentPreSignedUrl,
  uploadLessonMedia,
  getLessonVideoToken,
  requestPresignedUrls,
  finalizeLessonMedia,
} from "./lessonMediaController.js";
