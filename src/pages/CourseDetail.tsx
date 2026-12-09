import React, { useState, useEffect, useMemo } from 'react';
import { Course, User, InstructorProfile } from '../types';
import { 
  ArrowLeft, Clock, BookOpen, Star, CheckCircle, HelpCircle, 
  Award, ChevronRight, Sparkles, AlertCircle, AlertTriangle, 
  Globe, Shield, ShieldCheck, MessageSquare, Tv2,
  Lock, Unlock, Trophy, RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { getToken, getCourseRatings, submitCourseRating, ReviewRating, fetchInstructors, fetchStudentExams, checkoutManual, fetchProgress, saveProgress } from '../api';
import { Link } from '../utils/router';
import { SyllabusList } from '../components/public/SyllabusList';
import Announcements from './dashboard/Announcements';
import InstructorCard from '../components/InstructorCard';
import { StudentExamTaker } from '../components/StudentExamTaker';
import { feeLabel } from '../utils/fee';
import { cohortLine } from '../utils/cohort';
import brandLogo from '../assets/images/mountech_logo_1781293059155.jpg';

interface CourseDetailProps {
  course: Course;
  user: User;
  onBack: () => void;
  isEnrolled: boolean;
  onEnroll: (courseId: string) => void;
  isCompleted?: boolean;
  syncStatus?: { sheetsSynced: boolean; message?: string } | null;
  rawEnrollments?: any[];
  teachingCourseIds?: string[];
  onRefreshEnrollments?: () => Promise<void>;
}


export default function CourseDetail({ course, user: signedInUser, teachingCourseIds = [], onBack, isEnrolled, onEnroll, isCompleted = false, syncStatus, rawEnrollments = [], onRefreshEnrollments }: CourseDetailProps) {
  // An instructor has staff tools only on assigned courses; elsewhere they see
  // the course the way a student would. Admins keep full access.
  const isAssigned = signedInUser.role === 'instructor' && teachingCourseIds.includes(course.id);
  const user = useMemo<User>(
    () => (signedInUser.role === 'instructor' && !isAssigned ? { ...signedInUser, role: 'student' } : signedInUser),
    [signedInUser, isAssigned]
  );
  const hasEnrolledAccess = isEnrolled || isAssigned || user.role === 'admin';

  // Course Sunset & Certificate Confirmation states
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [confirmDownloadedAt, setConfirmDownloadedAt] = useState<string>('');
  const [downloadingCert, setDownloadingCert] = useState<boolean>(false);

  // Find enrollment metadata for current course
  const currentEnrollment = rawEnrollments.find(e => e.courseId === course.id);
  const certDownloadedAt = currentEnrollment?.certificate_downloaded_at;

  const getRemainingDays = () => {
    if (!certDownloadedAt) return null;
    const downloadedAt = new Date(certDownloadedAt);
    const now = new Date();
    const diffTime = now.getTime() - downloadedAt.getTime();
    const diffDays = 15 - diffTime / (1000 * 60 * 60 * 24);
    return diffDays;
  };

  const remainingDays = getRemainingDays();
  const isStaff = user?.role === 'admin' || user?.role === 'instructor';
  const isExpired = remainingDays !== null && remainingDays <= 0 && !isStaff;

  const handleDownloadCertificate = async (confirm: boolean = false) => {
    setDownloadingCert(true);
    const token = getToken();

    try {
      if (!token) {
        alert("Verification failure: Please sign in again.");
        return;
      }

      let downloadUrl = `/api/courses/${course.id}/certificate?token=${encodeURIComponent(token)}`;
      if (confirm) {
        downloadUrl += `&confirm=true`;
      }
      
      const response = await fetch(downloadUrl);
      if (response.status === 409) {
        const data = await response.json();
        setConfirmDownloadedAt(data.downloadedAt);
        setShowConfirmModal(true);
        return;
      }

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        alert(data?.error || response.statusText);
        return;
      }

      // Blob conversion and trigger native download
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `${course.id}_mountech_certificate.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);

      // Refresh enrollments to start/update sunset countdown banner!
      if (onRefreshEnrollments) {
        await onRefreshEnrollments();
      }
    } catch (e) {
      console.error("Certificate download error:", e);
      alert("Failed to secure PDF payload. Contact administrator.");
    } finally {
      setDownloadingCert(false);
    }
  };

  // Database Ratings States
  const [ratings, setRatings] = useState<ReviewRating[]>([]);
  const [averageRating, setAverageRating] = useState<number>(0);
  const [ratingCount, setRatingCount] = useState<number>(0);
  const [loadingRatings, setLoadingRatings] = useState(false);

  // Instructor Profiles States
  const [instructorsList, setInstructorsList] = useState<InstructorProfile[]>([]);
  const [loadingInstructors, setLoadingInstructors] = useState(false);

  const [userRating, setUserRating] = useState<number>(5);
  const [userHoverRating, setUserHoverRating] = useState<number | null>(null);
  const [userReview, setUserReview] = useState<string>('');
  const [submittingRating, setSubmittingRating] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');

  const loadRatings = async () => {
    setLoadingRatings(true);
    try {
      const res = await getCourseRatings(course.id);
      setRatings(res.ratings || []);
      if (res.count > 0) {
        setAverageRating(res.average);
        setRatingCount(res.count);
      } else {
        setAverageRating(0);
        setRatingCount(0);
      }
      
      // If current logged-in user already rated, we pre-populate the rating form
      if (user?.email) {
        const myRating = res.ratings?.find((r: any) => r.isMine);
        if (myRating) {
          setUserRating(myRating.rating);
          setUserReview(myRating.review);
        }
      }
    } catch (err) {
      console.error("Failed to load course ratings from DB:", err);
    } finally {
      setLoadingRatings(false);
    }
  };

  const loadInstructors = async () => {
    setLoadingInstructors(true);
    try {
      const res = await fetchInstructors();
      if (res && res.success) {
        setInstructorsList(res.profiles || []);
      }
    } catch (err) {
      console.warn("Failed to retrieve dynamic instructor profiles:", err);
    } finally {
      setLoadingInstructors(false);
    }
  };

  // SQLite Student Exams custom state loaders
  const [dbStudentExams, setDbStudentExams] = useState<any[]>([]);
  const [loadingDbStudentExams, setLoadingDbStudentExams] = useState<boolean>(false);
  const [activeDbExam, setActiveDbExam] = useState<any | null>(null);

  const loadDbStudentExams = async () => {
    if (!hasEnrolledAccess) return;
    setLoadingDbStudentExams(true);
    try {
      const res = await fetchStudentExams(course.id);
      if (res.success) {
        setDbStudentExams(res.exams || []);
      }
    } catch (err) {
      console.error("Failed to load student exams list:", err);
    } finally {
      setLoadingDbStudentExams(false);
    }
  };

  useEffect(() => {
    loadRatings();
    loadInstructors();
    if (hasEnrolledAccess) {
      loadDbStudentExams();
    }
    // Reset submission feedback states on course switch
    setSubmitSuccess('');
    setSubmitError('');
  }, [course.id, user?.email, hasEnrolledAccess]);

  const handleRatingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setSubmitSuccess('');
    setSubmittingRating(true);

    try {
      const res = await submitCourseRating(course.id, userRating, userReview);
      if (res.success) {
        setSubmitSuccess(res.message);
        await loadRatings();
      }
    } catch (err: any) {
      setSubmitError(err.message || 'Failed to submit rating. Please try again.');
    } finally {
      setSubmittingRating(false);
    }
  };

  // Lesson progress tracking state (persisted per course & scholar)
  const [completedLessons, setCompletedLessons] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem(`mountech_completed_lessons_${user?.email || 'guest'}_${course.id}`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const progressKey = `mountech_completed_lessons_${user?.email || 'guest'}_${course.id}`;

  // The server's progress wins; progress kept only in this browser is uploaded once.
  // Saving also records that this course was the last one opened.
  useEffect(() => {
    if (!hasEnrolledAccess) return;
    fetchProgress(course.id)
      .then((res) => {
        if (!res.saved) return saveProgress(course.id, completedLessons);
        setCompletedLessons(res.completed);
        localStorage.setItem(progressKey, JSON.stringify(res.completed));
        return saveProgress(course.id);
      })
      .catch((err) => console.warn('Could not load progress:', err.message));
  }, [course.id, hasEnrolledAccess]);

  const hasAssessment = dbStudentExams.length > 0;
  // No lesson material yet: students have no classroom to enter
  const learnerWaiting = !course.hasContent && user?.role === 'student';
  
  // Payment gateway checkout states
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [payError, setPayError] = useState('');
  const [payStep, setPayStep] = useState<'form' | 'pending_verification'>('form');
  const [paymentProcessLoading, setPaymentProcessLoading] = useState(false);

  // Nepalese Gateways States
  const [bankInfo, setBankInfo] = useState<any>(null);

  // Paid courses: record a pending registration; an admin approves it.
  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPayError('');
    setPaymentProcessLoading(true);
    checkoutManual(course.id, course.title)
      .then((res: any) => {
        setBankInfo(res);
        setPayStep('pending_verification');
      })
      .catch((err: any) => setPayError(err.message || 'Failed to register for this course.'))
      .finally(() => setPaymentProcessLoading(false));
  };

  const handleEnrollClick = () => {
    if (course.isPaid) {
      setShowPaymentModal(true);
    } else {
      onEnroll(course.id);
    }
  };

  return (
    <div id="course-detail-root" className="min-h-screen bg-white text-[#111827] font-sans flex flex-col justify-between">
      
      {/* Detail Header bar */}
      <header className="bg-white border-b border-[#e5e7eb] h-16 flex items-center sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 w-full flex items-center justify-between">
          <button
            id="detail-back-btn"
            onClick={onBack}
            className="flex items-center gap-2 text-xs uppercase font-mono tracking-wider font-bold text-[#4b5563] hover:text-[#0070f3] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to dashboard</span>
          </button>
          
          
        </div>
      </header>

      {isExpired ? (
        <div className="flex-grow flex flex-col items-center justify-center p-8 bg-[#f9fafb] text-center space-y-6 py-28 relative">
          <div className="p-5 bg-red-50 text-red-650 border border-red-200 rounded-3xl shadow-xs">
            <Lock className="w-12 h-12 stroke-[2.5]" />
          </div>
          <div className="max-w-md space-y-3">
            <h2 className="text-2xl font-extrabold text-[#111827] tracking-tight">Post-Completion Access Expired</h2>
            <p className="text-xs text-gray-500 leading-relaxed">
              Your 15-day post-completion access for <strong>{course.title}</strong> has expired. Congratulations on finishing the course!
            </p>
            <p className="text-xs text-gray-400">
              You can still generate and download your official academic completion certificate below.
            </p>
          </div>
          <div className="pt-4 border-t border-gray-200 max-w-xs w-full flex flex-col gap-3">
            <button
              onClick={() => handleDownloadCertificate()}
              disabled={downloadingCert}
              className="py-3 px-6 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Award className="w-4 h-4" />
              <span>{downloadingCert ? 'Generating Certificate...' : 'Download Certificate'}</span>
            </button>
            <button
              onClick={onBack}
              className="py-3 px-6 bg-white hover:bg-gray-50 border border-gray-250 text-gray-700 font-bold rounded-xl text-xs transition-colors cursor-pointer"
            >
              Back to dashboard
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Hero Banner Section (Clean Slate Theme) */}
          <section id="course-detail-banner" className="bg-[#f9fafb] text-[#111827] py-12 md:py-16 border-b border-[#e5e7eb] relative overflow-hidden">
            
            {/* Countdown Sunset Banner */}
            {remainingDays !== null && (
              <div className="bg-amber-50 border border-amber-200 px-6 py-3.5 mb-8 text-amber-955 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 max-w-7xl mx-auto rounded-xl shadow-2xs">
                <div className="flex items-center gap-3">
                  <div className="p-1.5 bg-amber-100 text-amber-800 rounded-lg shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-extrabold block text-amber-950">
                      Course Completed!
                    </span>
                    <span className="text-amber-700">
                      You have <strong className="text-amber-950 font-black">{Math.ceil(remainingDays)}</strong> days of access remaining to review these course materials and assignments.
                    </span>
                  </div>
                </div>
                <div className="flex gap-2 self-start sm:self-center">
                  <button
                    onClick={() => handleDownloadCertificate()}
                    disabled={downloadingCert}
                    className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-[10px] uppercase font-mono tracking-wider transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {downloadingCert ? 'Reindexing...' : 'Refresh Certificate'}
                  </button>
                </div>
              </div>
            )}
            
            <div className="max-w-7xl mx-auto px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 md:gap-12 items-center">
          
          {/* Hero Left Content (8 columns) */}
          <div className="lg:col-span-8 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <span id="detail-type-badge" className="text-[10px] font-mono tracking-wider text-[#0058c6] border border-[#0070f3]/25 bg-[#0070f3]/5 px-2.5 py-0.5 rounded font-bold uppercase">
                {course.type}
              </span>
              <span id="detail-topic-badge" className="text-[10px] font-mono tracking-wider text-emerald-700 border border-emerald-500/25 bg-emerald-50 px-2.5 py-0.5 rounded font-bold uppercase">
                {course.topic}
              </span>
              {course.difficulty && (
                <span id="detail-diff-badge" className="text-[10px] font-mono tracking-wider text-slate-700 border border-slate-200 bg-slate-50 px-2.5 py-0.5 rounded font-bold uppercase">
                  {course.difficulty}
                </span>
              )}
            </div>

            <h1 id="detail-course-title" className="text-3xl md:text-5xl font-sans font-extrabold text-[#111827] tracking-tight leading-tight">
              {course.title}
            </h1>

            <p id="detail-course-desc" className="text-[#4b5563] text-sm md:text-base leading-relaxed max-w-3xl">
              {course.fullDescription}
            </p>

            {/* Ratings & Metadata Row */}
            <div className="flex flex-wrap items-center gap-6 pt-2 text-xs font-mono text-gray-500">
              {ratingCount > 0 && (
                <div className="flex items-center gap-1" id="detail-rating">
                  <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                  <span className="font-bold text-[#111827]">{averageRating.toFixed(1)}</span>
                  <span>/ 5.0 ({ratingCount} {ratingCount === 1 ? 'rating' : 'ratings'})</span>
                </div>
              )}
              {course.duration && (
                <div id="detail-duration">
                  <span>Duration: </span>
                  <span className="text-[#111827] font-semibold">{course.duration}</span>
                </div>
              )}
              {course.lessonCount && (
                <div id="detail-lessons">
                  <span>Lectures: </span>
                  <span className="text-[#111827] font-semibold">{course.lessonCount}</span>
                </div>
              )}
            </div>
          </div>

          {/* Hero Right Visual Column - Card Illustration with Price badge */}
          <div className="lg:col-span-4 hidden lg:flex justify-end items-center">
            <div className={`w-full max-w-[300px] aspect-video rounded-xl overflow-hidden shadow-sm relative ${course.thumbnailBg} border border-gray-200 flex flex-col items-center justify-center p-6`}>
              <div className="absolute inset-0 bg-black/5 flex flex-col items-center justify-center">
                <Tv2 className="w-12 h-12 text-white/50 mb-1" />
                <span className="text-white text-xs font-mono font-bold uppercase tracking-wider bg-black/35 px-2.5 py-0.5 rounded backdrop-blur-md">
                  {course.type}
                </span>
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* Main Content Layout */}
      <main className="max-w-7xl mx-auto px-6 lg:px-8 py-10 flex-grow w-full">
        
        {hasEnrolledAccess && (
          <div className="mb-8 empty:hidden">
            <Announcements courseId={course.id} />
          </div>
        )}

        {/* ENROLLMENT WELCOME HEADER WITH PERSONALIZED ACCOUNT MESSAGE */}
        {hasEnrolledAccess && (
          <div 
            id="personalized-welcome-banner"
            className="mb-8 p-6 bg-gradient-to-r from-slate-50 to-blue-50/40 rounded-xl border border-blue-100 shadow-3xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-[#0070f3]">
                <Shield className="w-5 h-5 text-rose-650 shrink-0" />
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-rose-700">
                  {isEnrolled ? "ENROLLMENT VERIFIED" : "ADMIN OVERRIDE ACTIVE"}
                </span>
                
              </div>
              <h2 className="text-lg md:text-xl font-extrabold text-[#111827] tracking-tight">
                {isEnrolled ? `Welcome, ${user.name}` : `Administrative Course Viewer: ${course.title} 🔍`}
              </h2>
              <p className="text-xs text-gray-500 leading-relaxed">
                {isEnrolled 
                  ? (learnerWaiting ? "You are registered. Cohort dates to be announced." : `You are enrolled as ${user.email}.`)
                  : "As an administrator of MountTech Academy, you have complete override clearance to view sandbox files, test syllabus chapters, and inspect premium files without enrolling."}
              </p>
            </div>
            
            {!learnerWaiting && (
              <Link
                id="detail-workspace-quicklaunch-btn"
                href={`/courses/${course.id}/learn`}
                className="px-4 py-2 bg-[#111827] text-white hover:bg-[#0070f3] text-xs font-bold rounded-lg transition-all shadow-sm cursor-pointer select-none"
              >
                Open classroom
              </Link>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Left Column: Syllabus & Requirements & Resources (8 columns) */}
          <div className="lg:col-span-8 space-y-10">
            
            {/* The classroom shows the modules to enrolled learners; this list is for everyone else */}
            {!hasEnrolledAccess && course.syllabus.length > 0 && (
              <section id="syllabus-section-box">
                <h2 className="text-xl md:text-2xl font-bold text-[#111827] tracking-tight mb-4">Syllabus</h2>
                <SyllabusList items={course.syllabus} />
              </section>
            )}

            {/* GRADUATION EXAM SECTION */}
            {hasEnrolledAccess && hasAssessment && (
              <div id="graduation-exam-panel" className="bg-white rounded-xl border border-gray-200 p-6 md:p-8 shadow-sm space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-5">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl border border-indigo-100">
                      <Trophy className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-[#111827] tracking-tight flex items-center gap-2">
                        Course Assessment Portal
                      </h3>
                      <p className="text-xs text-gray-500">
                        Assessments set for this course.
                      </p>
                    </div>
                  </div>
                </div>

                {dbStudentExams.length > 0 ? (
                  <div className="space-y-6">
                    {/* If there is an active exam being taken */}
                    {activeDbExam ? (
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-1">
                        <StudentExamTaker
                          courseId={course.id}
                          exam={activeDbExam}
                          completedLessons={completedLessons}
                          onClose={async (completedAttempt) => {
                            setActiveDbExam(null);
                            await loadDbStudentExams();
                          }}
                        />
                      </div>
                    ) : (
                      /* List of available exams designed by instructors */
                      <div className="space-y-6">
                        <div className="p-4 bg-indigo-50 border border-indigo-100 rounded-xl text-xs text-indigo-950 flex gap-2.5">
                          <Sparkles className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold block">How the assessments work</span>
                            Press "Launch Assessment" to start an attempt. Your answers are marked when you submit them. Where a final exam is set, you must pass it to receive your certificate.
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4">
                          {dbStudentExams.map((exam) => {
                            const hasPassedThis = exam.passed || (exam.bestAttempt && exam.bestAttempt.passed === 1);
                            
                            // Client-side & Server-side dual lock calculation
                            const isExamFinal = !exam.exam_type || exam.exam_type === 'final';
                            let isExamLocked = exam.isLocked === 1 || exam.isLocked === true;
                            let examRequiredChapters: string[] = [];

                            if (!isExamLocked) {
                              if (exam.exam_type === 'lesson') {
                                isExamLocked = false;
                              } else if (course.syllabus) {
                                let targetIndex = course.syllabus.length;
                                if (exam.chapter_id) {
                                  const matchIndex = course.syllabus.findIndex(
                                    (item: any) => item.chapter && item.chapter.trim().toLowerCase() === exam.chapter_id.trim().toLowerCase()
                                  );
                                  if (matchIndex !== -1) {
                                    targetIndex = matchIndex + 1; // Require current chapter completed
                                  } else {
                                    targetIndex = 0; // Unknown chapter is unlocked
                                  }
                                }

                                // Find missing chapters
                                for (let i = 0; i < targetIndex; i++) {
                                  if (!completedLessons.includes(i)) {
                                    isExamLocked = true;
                                    examRequiredChapters.push(course.syllabus[i].chapter || `Lesson ${i + 1}`);
                                  }
                                }
                              }
                            } else {
                              if (exam.exam_type === 'final') {
                                examRequiredChapters = ['all lesson-level quizzes inside the syllabus'];
                              } else {
                                examRequiredChapters = [`the previous quiz (${exam.lesson_reference || 'prior lesson chapter'})`];
                              }
                            }

                            return (
                              <div key={exam.id} className={`bg-white border rounded-xl p-5 transition-all space-y-4 ${
                                isExamLocked ? 'border-gray-250 bg-gray-50/40 opacity-85' : 'border-gray-150 hover:border-indigo-200'
                              }`}>
                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                  <div>
                                    <h4 className="font-bold text-gray-900 text-sm flex flex-wrap items-center gap-2">
                                      <span>{exam.title}</span>
                                      {hasPassedThis && (
                                        <span className="bg-emerald-50 text-emerald-700 border border-emerald-250 text-[9px] font-bold font-mono px-2 py-0.5 rounded-full uppercase">
                                          Passed & Approved
                                        </span>
                                      )}
                                      {isExamLocked && (
                                        <span className="inline-flex items-center gap-1 bg-red-50 text-red-700 border border-red-200 text-[9px] font-bold font-mono px-2 py-0.5 rounded-full uppercase">
                                          <Lock className="w-2.5 h-2.5 shrink-0" />
                                          Locked Check
                                        </span>
                                      )}
                                      {!isExamLocked && !hasPassedThis && (
                                        <span className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-bold font-mono px-2 py-0.5 rounded-full uppercase">
                                          <Unlock className="w-2.5 h-2.5 shrink-0" />
                                          Ready
                                        </span>
                                      )}
                                    </h4>

                                    <div className="flex flex-wrap gap-1.5 mt-1.5 mb-2">
                                      {exam.exam_type === 'lesson' ? (
                                        <span className="inline-flex items-center gap-1 text-[9px] font-mono font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                                          <BookOpen className="w-2.5 h-2.5" />
                                          Lesson Quiz • {exam.lesson_reference || "Lesson Level"}
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 text-[9px] font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-150 px-2 py-0.5 rounded">
                                          <Award className="w-2.5 h-2.5" />
                                          Final Exam
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-gray-550 mt-1">{exam.description || <span className="italic text-gray-400">No descriptive requirements set.</span>}</p>

                                    {isExamLocked && (
                                      <div className="mt-2.5 p-2.5 bg-red-50/60 border border-red-100 rounded-lg text-[11px] text-red-800 flex items-center gap-1.5 font-sans">
                                        <AlertTriangle className="w-3.5 h-3.5 text-red-650 shrink-0" />
                                        <span>
                                          <strong>Prerequisite Required:</strong> Complete {
                                            isExamFinal 
                                              ? 'all syllabus lessons to unlock the Final Exam.' 
                                              : `lessons: ${examRequiredChapters.join(', ')}`
                                          }
                                        </span>
                                      </div>
                                    )}
                                  </div>

                                  <div className="text-right shrink-0">
                                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider bg-indigo-50 border border-indigo-150 text-indigo-700 px-2 py-1 rounded">
                                      Passing standard: {exam.passing_score_percentage || 70}%
                                    </span>
                                  </div>
                                </div>

                                <div className="border-t border-gray-100 pt-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-gray-500">
                                  <span>Pool draw: {exam.questions_to_display || 5} random questions</span>
                                  
                                  {isExamLocked ? (
                                    <button
                                      type="button"
                                      disabled
                                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-gray-100 border border-gray-200 text-gray-400 font-semibold text-xs rounded-lg cursor-not-allowed font-sans select-none"
                                    >
                                      <Lock className="w-3.5 h-3.5" />
                                      <span>Locked</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setActiveDbExam(exam)}
                                      className="inline-flex items-center gap-1 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer select-none font-sans"
                                    >
                                      <span>Launch Assessment</span>
                                      <ChevronRight className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>

                                {/* Previous attempts listing */}
                                {exam.attempts && exam.attempts.length > 0 && (
                                  <div className="bg-slate-50 rounded-lg p-3 space-y-2 mt-2">
                                    <h5 className="text-[10px] font-bold font-mono text-gray-400 uppercase tracking-wider">Attempt history</h5>
                                    <div className="space-y-1.5 divide-y divide-gray-150">
                                      {exam.attempts.map((att: any) => (
                                        <div key={att.id} className="pt-1.5 first:pt-0 flex items-center justify-between text-xs text-gray-650 font-sans">
                                          <div className="flex items-center gap-2 animate-fade-in">
                                            <span className="font-mono text-[10px] text-gray-400">ID #{att.id}</span>
                                            <span>
                                              Date: {att.completed_at ? new Date(att.completed_at).toLocaleDateString() : 'Incomplete'}
                                            </span>
                                          </div>
                                          <div className="flex items-center gap-3 font-mono">
                                            <span className={`font-bold ${att.passed === 1 ? 'text-emerald-700' : 'text-rose-600'}`}>
                                              {att.score}% {att.passed === 1 ? 'Passed' : 'Failed'}
                                            </span>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            )}

            {/* Student Requirements Box */}
            {course.requirements.length > 0 && (
            <div id="requirements-section-box" className="bg-white rounded-xl border border-gray-200 p-6 md:p-8 shadow-3xs">
              <div className="flex items-center gap-2 mb-5">
                <AlertCircle className="w-5 h-5 text-gray-805" />
                <h2 className="text-lg md:text-xl font-bold text-[#111827] tracking-tight">
                  Requirements
                </h2>
              </div>
              
              <ul className="list-inside space-y-3">
                {course.requirements.map((req, index) => (
                  <li key={index} id={`req-item-${index}`} className="text-xs md:text-sm text-gray-600 flex gap-2.5 items-start">
                    <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{req}</span>
                  </li>
                ))}
              </ul>
            </div>
            )}

            {/* Meet the Instructor Box */}
            {(course.instructors?.length || course.instructorName) ? (
            <div id="instructor-profile-box" className="bg-white rounded-xl border border-gray-200 p-6 md:p-8 shadow-3xs">
              <h2 className="text-lg md:text-xl font-bold text-[#111827] tracking-tight mb-5">
                Meet Your Instructors
              </h2>
              
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {(() => {
                  const instructorsToRender = (course.instructors && course.instructors.length > 0)
                    ? course.instructors
                    : [{ id: course.instructor_profile_id, name: course.instructorName, title: course.instructorTitle, avatar: undefined as string | undefined }];

                  return instructorsToRender.map((inst: any, index) => {
                    const matchInst = instructorsList.find(
                      (p) =>
                        (inst.id && p.id === Number(inst.id)) ||
                        p.full_name.trim().toLowerCase() === (inst.name || '').trim().toLowerCase() ||
                        (inst.name || '').toLowerCase().includes(p.full_name.trim().toLowerCase())
                    );

                    if (matchInst) {
                      return (
                        <div key={index} className="border border-slate-100 rounded-xl p-4 bg-slate-50/50">
                          <InstructorCard profile={matchInst} />
                        </div>
                      );
                    }

                    if (!inst.name) return null;

                    return (
                      <div key={index} className="flex flex-col sm:flex-row gap-5 items-start sm:items-center border border-slate-150 rounded-xl p-4 bg-slate-50/50">
                        {inst.avatar ? (
                          <img
                            src={inst.avatar}
                            alt={inst.name}
                            className="w-14 h-14 rounded-full object-cover shrink-0 shadow-2xs"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-full bg-[#111827] text-[#ffffff] flex items-center justify-center font-bold text-xl shrink-0 shadow-2xs">
                            {inst.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        
                        <div className="space-y-1 text-xs md:text-sm">
                          <h4 className="text-[#111827] font-bold text-sm tracking-tight md:text-base">
                            {inst.name}
                          </h4>
                          <p className="text-gray-405 font-mono text-xs">
                            {inst.title}
                          </p>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
            ) : null}

            {/* Scholar Feedback & Star Rating Box */}
            <div id="course-rating-reviews-hub" className="bg-white rounded-xl border border-gray-200 p-6 md:p-8 shadow-3xs space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-5">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl border border-amber-100">
                    <Star className="w-6 h-6 fill-amber-500 text-amber-500" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-[#111827] tracking-tight">
                      Scholar Reviews & Ratings
                    </h3>
                    <p className="text-xs text-gray-500">
                      Ratings and reviews of this course.
                    </p>
                  </div>
                </div>
              </div>

              {/* Rating Stats Overview Grid */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center bg-slate-50 border border-gray-150 rounded-xl p-6">
                <div className="md:col-span-4 text-center border-b md:border-b-0 md:border-r border-gray-200 pb-4 md:pb-0 md:pr-4">
                  <span className="text-[10px] font-mono tracking-wider text-gray-600 font-bold uppercase block">AVERAGE SCORE</span>
                  <div className="text-5xl font-extrabold text-[#111827] mt-1">
                    {averageRating.toFixed(1)}
                  </div>
                  <div className="flex justify-center gap-1 my-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-4 h-4 ${
                          star <= Math.round(averageRating)
                            ? "text-amber-500 fill-amber-500"
                            : "text-gray-300"
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-xs font-mono text-gray-500">
                    {ratingCount} verified {ratingCount === 1 ? 'review' : 'reviews'}
                  </span>
                </div>

                <div className="md:col-span-8 flex flex-col justify-center space-y-2 text-xs font-mono text-gray-600 pl-0 md:pl-4">
                  {[5, 4, 3, 2, 1].map((score) => {
                    const matches = ratings.filter((r) => r.rating === score).length;
                    const percent = ratingCount > 0 ? (matches / ratingCount) * 100 : 0;
                    return (
                      <div key={score} className="flex items-center gap-3">
                        <span className="w-3 text-right">{score}★</span>
                        <div className="flex-1 h-2.5 bg-gray-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-amber-500 rounded-full transition-all duration-500"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                        <span className="w-8 text-right text-gray-400 font-bold">
                          {matches}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Star Rating Submission Form */}
              <div className="bg-gradient-to-r from-blue-50/20 to-indigo-50/10 border border-blue-100/50 rounded-xl p-5 md:p-6 space-y-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-800">Submit Your Course Rating</h4>
                  <p className="text-xs text-slate-500">
                    Share your technical and laboratory study experience with future scholars.
                  </p>
                </div>

                <form onSubmit={handleRatingSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-mono font-bold tracking-wide text-slate-500 uppercase block">
                      Select Rating Standard
                    </label>
                    <div className="flex items-center gap-1.5 pt-0.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setUserRating(star)}
                          onMouseEnter={() => setUserHoverRating(star)}
                          onMouseLeave={() => setUserHoverRating(null)}
                          aria-label={`${star} star${star > 1 ? 's' : ''}`}
                          aria-pressed={userRating === star}
                          className="rounded focus-visible:outline-2 focus-visible:outline-[#163d63] transition-transform active:scale-95 cursor-pointer"
                        >
                          <Star
                            className={`w-7 h-7 ${
                              star <= (userHoverRating ?? userRating)
                                ? 'text-amber-500 fill-amber-500 scale-105'
                                : 'text-slate-200 hover:text-amber-700'
                            } transition-all`}
                          />
                        </button>
                      ))}
                      <span className="text-xs font-mono text-slate-500 ml-3 font-semibold">
                        {(userHoverRating ?? userRating) === 5 && 'Excellent (5/5)'}
                        {(userHoverRating ?? userRating) === 4 && 'Very Good (4/5)'}
                        {(userHoverRating ?? userRating) === 3 && 'Average (3/5)'}
                        {(userHoverRating ?? userRating) === 2 && 'Below Par (2/5)'}
                        {(userHoverRating ?? userRating) === 1 && 'Unsatisfactory (1/5)'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-mono font-bold tracking-wide text-slate-500 uppercase block">
                      Write Review (Optional)
                    </label>
                    <textarea
                      value={userReview}
                      onChange={(e) => setUserReview(e.target.value)}
                      placeholder="Discuss the structures, coding whiteboards, play labs, or final exams..."
                      rows={3}
                      className="w-full text-xs border border-gray-200 hover:border-blue-300 focus:border-[#0070f3] rounded-lg p-3 outline-none transition-all placeholder:text-gray-400 focus:ring-1 focus:ring-blue-100 font-sans"
                    />
                  </div>

                  {submitError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg font-mono flex gap-1.5 items-center">
                      <AlertCircle className="w-4 h-4 text-rose-600" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  {submitSuccess && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs rounded-lg font-semibold flex gap-1.5 items-center animate-pulse">
                      <CheckCircle className="w-4 h-4 text-emerald-600" />
                      <span>{submitSuccess}</span>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={submittingRating}
                      className="px-4 py-2 bg-[#0070f3] hover:bg-[#0051b3] disabled:bg-slate-300 text-white font-mono font-bold text-xs uppercase tracking-wider rounded-lg shadow-sm transition-all focus:outline-none cursor-pointer flex items-center gap-1.5"
                    >
                      {submittingRating ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Submitting...</span>
                        </>
                      ) : (
                        <span>Submit Scholar Review</span>
                      )}
                    </button>
                  </div>
                </form>
              </div>

              {/* Reviews List */}
              <div className="space-y-4">
                <span className="text-[10px] font-mono font-bold tracking-wider text-gray-600 uppercase block">
                  SCHOLAR REGISTRY ENTRIES ({ratings.length})
                </span>

                {ratings.length === 0 ? (
                  <div className="text-center py-8 rounded-xl border border-dashed border-gray-200 bg-slate-50/50">
                    <MessageSquare className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs text-slate-500 font-medium font-sans">No reviews submitted yet.</p>
                    <p className="text-[10px] text-slate-600 mt-0.5 font-sans">Be the first to rate this course and share feedback!</p>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100 max-h-[400px] overflow-y-auto pr-2 space-y-4">
                    {ratings.map((ratingItem) => (
                      <div key={ratingItem.id} className="pt-4 first:pt-0 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-sm text-slate-900 block leading-none font-sans">
                              {ratingItem.name || 'Anonymous Student'}
                            </span>
                            <span className="text-[10px] font-mono text-[#0070f3] mt-1 block">
                              {ratingItem.email === user?.email?.toLowerCase() ? 'You' : 'Verified Scholar'}
                            </span>
                          </div>
                          <div className="text-right">
                            <div className="flex gap-0.5 justify-end">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                  key={star}
                                  className={`w-3.5 h-3.5 ${
                                    star <= ratingItem.rating
                                      ? 'text-amber-500 fill-amber-500'
                                      : 'text-gray-200'
                                  }`}
                                />
                              ))}
                            </div>
                            <span className="text-[10px] font-mono text-gray-400 mt-1 block">
                              {new Date(ratingItem.timestamp).toLocaleDateString(undefined, {
                                year: 'numeric',
                                month: 'short',
                                day: 'numeric'
                              })}
                            </span>
                          </div>
                        </div>

                        {ratingItem.review && (
                          <p className="text-xs text-gray-650 leading-relaxed font-sans mt-1 p-2 bg-slate-50/60 rounded-md border border-slate-100 italic">
                            "{ratingItem.review}"
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

          </div>

          {/* Right Column: Sticky Action Widget (4 columns) */}
          <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-6">
            
            <div id="detail-sticky-enroll-box" className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-5">
              
              <div className="space-y-1 text-center md:text-left">
                <span className="text-[10px] font-mono tracking-wider text-gray-600 font-bold uppercase block">
                  Course fee
                </span>
                <div className="text-3xl font-sans font-black text-[#111827] flex items-center gap-1.5 justify-center md:justify-start">
                  <span>{feeLabel(course)}</span>
                </div>
                {cohortLine(course) && (
                  <span className="text-xs font-semibold text-slate-700 block">{cohortLine(course)}</span>
                )}
              </div>

              {/* Action Button Trigger */}
              {isEnrolled ? (
                <div className="space-y-3">
                  <div className="p-3 bg-emerald-50 border border-emerald-100 text-emerald-850 rounded-lg text-xs leading-relaxed flex gap-2 items-start" id="enrollment-status-toast">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block text-emerald-950">Enrollment Verified</span>
                      {learnerWaiting ? 'You are registered for this course.' : 'You are enrolled. Your modules, classes and materials are in the classroom.'}
                    </div>
                  </div>

                  <div className="p-4 bg-blue-50 border border-blue-100 rounded-lg text-xs space-y-3" id="completion-status-box">
                    <p className="text-gray-700 leading-relaxed">
                      {isCompleted
                        ? 'You have completed this course.'
                        : 'Modules, classes, capstone and project, and what is still needed for your certificate.'}
                    </p>
                    <Link
                      href={`/courses/${course.id}/learn`}
                      className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg flex items-center justify-center gap-1.5"
                    >
                      <Award className="w-4 h-4 shrink-0" />
                      <span>{isCompleted ? 'Get your certificate' : 'Open classroom'}</span>
                    </Link>
                  </div>

                </div>
              ) : user && user.role === 'admin' ? (
                <div className="space-y-3">
                  <div className="p-3 bg-rose-50 border border-rose-150 text-rose-800 rounded-lg text-xs leading-relaxed flex gap-2 items-start" id="admin-override-toast">
                    <Shield className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block text-rose-950">Administrative Clearance</span>
                      You hold an administrator account, so the course materials are open to you.
                    </div>
                  </div>

                  <Link
                    href={`/courses/${course.id}/learn`}
                    className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5"
                  >
                    Open classroom
                  </Link>
                </div>
              ) : (
                <button
                  id="enroll-course-action-btn"
                  onClick={handleEnrollClick}
                  className="w-full bg-[#0070f3] hover:bg-[#0051b3] text-white font-bold rounded-lg text-xs transition-all duration-200 py-3 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs uppercase tracking-wider font-mono text-[10px]"
                >
                  <Award className="w-4 h-4 text-white shrink-0" />
                  <span>{course.isPaid ? 'Purchase & Enroll' : 'Enroll in Course'}</span>
                </button>
              )}

            </div>

            {/* Quick help context card */}
            <div id="sticky-help-box" className="bg-[#f9fafb] rounded-xl border border-gray-250 p-5 space-y-2">
              <div className="flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-gray-450" />
                <h4 className="text-[10px] font-mono font-bold text-gray-700 uppercase">Need assistance?</h4>
              </div>
              <p className="text-[11px] text-gray-500 leading-relaxed">
                Questions or problems? Reach us at: <span className="font-semibold text-[#0058c6]">aimldsn@gmail.com</span>
              </p>
            </div>

          </div>

        </div>
      </main>

      {/* STYLISH MODAL DIALOG PRESET: PREMIUM MEMEBRSHIP SECURE CHECKOUT GATEWAY */}
      <AnimatePresence>
        {showPaymentModal && (
          <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-gray-150 overflow-hidden"
              id="payment-modal-box"
            >
              {/* Modal header branding */}
              <div className="bg-[#f9fafb] px-6 py-4 border-b border-gray-150 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <img src={brandLogo} alt="Mountech Academy Logo" className="w-6 h-6 rounded object-cover select-none border border-gray-200" referrerPolicy="no-referrer" />
                  <span className="text-xs uppercase font-mono tracking-wider text-gray-700 font-bold">Course Registration</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowPaymentModal(false);
                    setPayError('');
                    setPayStep('form');
                  }}
                  className="text-gray-400 hover:text-gray-600 font-bold text-sm cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Form & Loader Container processes */}
              <div className="p-6">

                {payStep === 'form' && (
                  <form onSubmit={handlePaymentSubmit} className="space-y-4">
                    <div className="text-center pb-2 border-b border-gray-100">
                      <span className="text-[10px] font-mono font-bold text-gray-400 uppercase tracking-widest block">Registering for</span>
                      <h3 className="text-base font-extrabold text-[#111827] line-clamp-1">{course.title}</h3>
                      <div className="text-2xl font-black text-blue-650 mt-1">{feeLabel(course)}</div>
                    </div>

                    {payError && (
                      <div className="p-3 bg-red-50 border border-red-100 text-red-800 rounded-lg text-xs flex gap-2 items-center" id="payment-error-toast">
                        <AlertCircle className="w-4 h-4 text-red-650 shrink-0" />
                        <span className="font-semibold">{payError}</span>
                      </div>
                    )}

                      <div className="space-y-3" id="manual-checkout-preview-pane">
                        <div className="p-3 bg-indigo-50 rounded-lg flex items-start gap-2 text-indigo-800 text-[11px] border border-indigo-100">
                          <Globe className="w-4 h-4 shrink-0 text-indigo-600 mt-0.5 animate-pulse" />
                          <div className="space-y-1">
                            <span className="font-bold block text-indigo-950">Register now, pay later</span>
                            <span>Click <strong>Register</strong> to save your place. No payment is taken now.</span>
                          </div>
                        </div>
                        <div className="bg-gray-50 border border-gray-200 p-4 rounded-xl text-center flex flex-col items-center justify-center space-y-1 text-gray-500">
                          <ShieldCheck className="w-7 h-7 text-indigo-500" />
                          <span className="text-[11px] font-semibold leading-normal font-sans">Our team will contact you about payment.</span>
                        </div>
                      </div>

                    {/* Action trigger button */}
                    <button
                      type="submit"
                      disabled={paymentProcessLoading}
                      className="w-full py-3 text-white rounded-xl text-xs font-bold uppercase font-mono tracking-wider cursor-pointer shadow-sm flex items-center justify-center gap-1.5 transition-all bg-indigo-600 hover:bg-indigo-700"
                    >
                      {paymentProcessLoading ? (
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <span>Register</span>
                      )}
                    </button>
                  </form>
                )}

                {/* STEP FIVE: PENDING MANUAL BANK VERIFICATION SCREEN */}
                {payStep === 'pending_verification' && bankInfo && (
                  <div className="space-y-4 py-2" id="pending-bank-verification-screen">
                    <div className="text-center">
                      <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-2">
                        <Clock className="w-5 h-5 animate-spin text-amber-600" style={{ animationDuration: '4s' }} />
                      </div>
                      <span className="text-[9px] font-mono font-bold text-amber-600 uppercase tracking-widest block">In Queue</span>
                      <h3 className="text-sm font-extrabold text-[#111827]">Order Pending Verification</h3>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        Your registration is saved. Payment is pending.
                      </p>
                    </div>

                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900 leading-relaxed" id="payment-not-open-notice">
                      <strong>Please do not send any money yet.</strong> Online payment details are not available.
                      Our team will contact you at <strong>{user.email}</strong> about how to pay.
                    </div>

                    <div className="bg-indigo-50 border border-indigo-150 rounded-xl p-4 text-center space-y-1.5" id="payment-reference-container">
                      <span className="text-[9px] font-mono font-bold text-indigo-600 uppercase tracking-widest block">Your registration reference</span>
                      <div className="text-xl font-black text-indigo-950 font-mono tracking-widest select-all bg-white py-1.5 px-6 rounded-lg border border-indigo-200 inline-block">
                        {bankInfo.payment_reference}
                      </div>
                      <p className="text-[10px] text-indigo-900">The course opens once an administrator confirms your payment.</p>
                    </div>

                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShowPaymentModal(false);
                          setPayStep('form');
                          setPayError('');
                          setBankInfo(null);
                        }}
                        className="w-full py-2.5 bg-gray-900 hover:bg-black text-white rounded-xl text-xs font-bold uppercase font-mono tracking-wider cursor-pointer shadow-sm text-center block hover:opacity-90"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                )}

              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      </>
      )}

      {/* Footer Bar */}
      <footer className="bg-[#f9fafb] text-gray-600 py-8 border-t border-[#e5e7eb]">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between text-[11px] text-gray-600">
          <div>
            © 2026 MounTech Solution
          </div>
          <div className="flex gap-4 mt-4 sm:mt-0">
            <a href="/terms" target="_blank" rel="noreferrer" className="hover:text-gray-600 font-semibold">Terms of Service</a>
            <a href="/privacy" target="_blank" rel="noreferrer" className="hover:text-gray-600 font-semibold">Privacy Policy</a>
          </div>
        </div>
      </footer>

      {showConfirmModal && confirmDownloadedAt && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in" id="expired-cert-confirm-modal-detail">
          <div className="bg-white border border-gray-100 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4 animate-scale-up">
            <div className="flex items-start gap-4 text-left">
              <div className="p-3 bg-amber-50 text-amber-600 border border-amber-100 rounded-xl">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-[#111827] tracking-tight">Certificate Already Issued</h3>
                <p className="text-xs text-gray-500 leading-relaxed">
                  You previously downloaded this official certificate on <strong className="text-gray-800">{new Date(confirmDownloadedAt).toLocaleString()}</strong>.
                </p>
                <p className="text-xs text-gray-400 leading-relaxed">
                  Would you like to generate and download a fresh copy? Note: This will not re-trigger or extend your 15-day sunset access countdown.
                </p>
              </div>
            </div>

            <div className="flex gap-3 justify-end pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowConfirmModal(false);
                  setConfirmDownloadedAt('');
                }}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-lg text-xs cursor-pointer select-none transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setShowConfirmModal(false);
                  setConfirmDownloadedAt('');
                  await handleDownloadCertificate(true);
                }}
                className="px-4 py-2 bg-[#0070f3] hover:bg-blue-600 active:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer select-none transition-colors"
                id="btn-confirm-download-again-detail"
              >
                Download Again
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
