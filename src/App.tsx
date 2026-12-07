import React, { useState, useEffect, lazy, Suspense } from 'react';
import { Course, User } from './types';
import SignIn from './pages/SignIn';
import Home from './pages/public/Home';
import Catalog from './pages/public/Catalog';
import CoursePage from './pages/public/CoursePage';
import Legal from './pages/public/Legal';
import { SchoolPage, TrainingPage } from './pages/public/Programme';
import InstructorRoute from './components/InstructorRoute';
import { navigate, rememberReturnTo, safeNext, takeReturnTo, usePath } from './utils/router';
import { getProfile, getEnrollments, enrollInCourse, completeCourse, clearToken, getToken, fetchCoursesList, fetchAdminCoursesList } from './api';

// The signed-in screens are large, so visitors do not download them
const Courses = lazy(() => import('./pages/Courses'));
const CourseDetail = lazy(() => import('./pages/CourseDetail'));
const InstructorPortal = lazy(() => import('./pages/InstructorPortal'));
const Dashboard = lazy(() => import('./pages/dashboard/Dashboard'));

function Loader() {
  return (
    <div id="loader-wrapper" role="status" className="min-h-screen bg-[#f9fafb] flex flex-col items-center justify-center font-sans">
      <div className="w-12 h-12 border-4 border-[#163d63] border-t-transparent rounded-full animate-spin mb-4" />
      <span className="text-sm text-slate-600">Loading…</span>
    </div>
  );
}

function Redirect({ to }: { to: string }) {
  useEffect(() => navigate(to, { replace: true }), [to]);
  return <Loader />;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [missingCourseId, setMissingCourseId] = useState('');
  const [enrolledCourseIds, setEnrolledCourseIds] = useState<string[]>([]);
  const [completedCourseIds, setCompletedCourseIds] = useState<string[]>([]);
  const [rawEnrollments, setRawEnrollments] = useState<any[]>([]);
  const [teachingCourseIds, setTeachingCourseIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState<{ sheetsSynced: boolean; message?: string } | null>(null);
  const path = usePath();
  const courseId = path.match(/^\/courses\/([^/]+)\/?$/)?.[1] || '';
  // Read once: the sign-in page removes the token from the address bar
  const [passwordLink] = useState(() => new URLSearchParams(window.location.search).has('resetToken'));

  // Public pages set their own titles
  useEffect(() => {
    if (path === '/signin') document.title = 'Sign in | Mountech Academy';
    if (path === '/workspace') document.title = 'Workspace | Mountech Academy';
  }, [path]);

  // Remember where a visitor was heading when they were sent to sign in
  useEffect(() => {
    const next = safeNext(new URLSearchParams(window.location.search).get('next'));
    if (path === '/signin' && next) rememberReturnTo(next);
  }, [path]);

  // A signed-in visit to /courses/:id loads that course, including locked ones for admins
  useEffect(() => {
    if (!user || !courseId || selectedCourse?.id === courseId) return;
    setMissingCourseId('');
    const load = user.role === 'admin' ? fetchAdminCoursesList : fetchCoursesList;
    load()
      .then((res) => {
        const course = res.courses.find((c) => c.id === courseId);
        if (course) setSelectedCourse(course);
        else setMissingCourseId(courseId);
      })
      .catch(() => setMissingCourseId(courseId));
  }, [user, courseId, selectedCourse?.id]);

  // Initialize and validate the user session
  useEffect(() => {
    async function checkAuthSession() {
      const token = getToken();
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const profileData = await getProfile();
        setUser(profileData.user);

        const enrollmentsData = await getEnrollments();
        setEnrolledCourseIds(enrollmentsData.enrollments);
        setCompletedCourseIds(enrollmentsData.completions || []);
        setRawEnrollments(enrollmentsData.rawEnrollments || []);
        setTeachingCourseIds(enrollmentsData.teaching || []);
        setSyncStatus({ 
          sheetsSynced: enrollmentsData.sheetsSynced,
          message: enrollmentsData.warning 
        });
      } catch (err) {
        console.warn('Session expired or signature unverified. Re-authenticating.');
        clearToken();
        setUser(null);
      } finally {
        setLoading(false);
      }
    }

    checkAuthSession();
  }, []);

  // Handle Login / Registration Success
  const handleSignInSuccess = async (signedInUser: User) => {
    setSelectedCourse(null);
    setLoading(true);
    const next = safeNext(new URLSearchParams(window.location.search).get('next'));
    const destination = next || takeReturnTo() || '/dashboard';
    rememberReturnTo(null);
    navigate(destination, { replace: true });
    setUser(signedInUser);

    try {
      const enrollmentsData = await getEnrollments();
      setEnrolledCourseIds(enrollmentsData.enrollments);
      setCompletedCourseIds(enrollmentsData.completions || []);
      setRawEnrollments(enrollmentsData.rawEnrollments || []);
      setTeachingCourseIds(enrollmentsData.teaching || []);
      setSyncStatus({ 
        sheetsSynced: enrollmentsData.sheetsSynced,
        message: enrollmentsData.warning 
      });
    } catch (e) {
      console.warn('Could not sync remote sheets enrollments on sign-in:', e);
    } finally {
      setLoading(false);
    }
  };

  // Sign out
  const handleSignOut = () => {
    clearToken();
    setUser(null);
    setSelectedCourse(null);
    navigate('/');
    setEnrolledCourseIds([]);
    setCompletedCourseIds([]);
    setRawEnrollments([]);
    setTeachingCourseIds([]);
    setSyncStatus(null);
  };

  // Select a course to open detailed syllabus
  const handleSelectCourse = (course: Course) => {
    setSelectedCourse(course);
    navigate(`/courses/${course.id}`);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  // Back button trigger
  const handleBackToCatalog = async () => {
    setSelectedCourse(null);
    navigate('/dashboard');
    window.scrollTo({ top: 0, behavior: 'instant' });

    // Quiet refresh to guarantee latest row states from sheet
    try {
      const enrollmentsData = await getEnrollments();
      setEnrolledCourseIds(enrollmentsData.enrollments);
      setCompletedCourseIds(enrollmentsData.completions || []);
      setRawEnrollments(enrollmentsData.rawEnrollments || []);
      setTeachingCourseIds(enrollmentsData.teaching || []);
    } catch (e) {
      // Ignored quiet logs
    }
  };

  // Submit enrollment securely to backend (syncs with Google Sheet)
  const handleEnrollCourse = async (courseId: string) => {
    if (!user || !selectedCourse) return;

    try {
      const enrollResponse = await enrollInCourse(courseId, selectedCourse.title);
      
      // Fetch latest sheets synchronization to verify matching rows
      const enrollmentsData = await getEnrollments();
      setEnrolledCourseIds(enrollmentsData.enrollments);
      setCompletedCourseIds(enrollmentsData.completions || []);
      setRawEnrollments(enrollmentsData.rawEnrollments || []);
      setTeachingCourseIds(enrollmentsData.teaching || []);
      
      setSyncStatus({
        sheetsSynced: enrollResponse.sheetsSynced,
        message: enrollResponse.warning || enrollResponse.errorDetails
      });
    } catch (error: any) {
      console.error('Enrollment submission issue:', error);
      // The server decides who is enrolled; never unlock a course locally.
      alert(error.message || 'Enrollment failed. Please try again.');
    }
  };

  // Submit completion securely to backend (syncs with Google Sheet status)
  const handleCompleteCourse = async (courseId: string) => {
    if (!user) return;

    try {
      const response = await completeCourse(courseId);
      const enrollmentsData = await getEnrollments();
      setEnrolledCourseIds(enrollmentsData.enrollments);
      setCompletedCourseIds(enrollmentsData.completions || []);
      setRawEnrollments(enrollmentsData.rawEnrollments || []);
      setTeachingCourseIds(enrollmentsData.teaching || []);

      setSyncStatus({
        sheetsSynced: response.sheetsSynced,
        message: response.warning || response.message
      });
    } catch (error: any) {
      console.error('Completion submission issue:', error);
      // Local optimistic fallback
      if (!completedCourseIds.includes(courseId)) {
        setCompletedCourseIds([...completedCourseIds, courseId]);
      }
      setSyncStatus({
        sheetsSynced: false,
        message: "Marked completed in local container memory fallback."
      });
    }
  };

  if (loading) return <Loader />;

  const signIn = <SignIn onSignInSuccess={handleSignInSuccess} />;

  const screen = () => {
    if (path === '/') return <Home user={user} />;
    if (/^\/courses\/?$/.test(path)) return <Catalog user={user} />;
    if (path === '/ai-in-school') return <SchoolPage user={user} />;
    if (path === '/ai-training') return <TrainingPage user={user} />;
    if (path === '/privacy') return <Legal user={user} name="Privacy" />;
    if (path === '/terms') return <Legal user={user} name="Terms" />;
    if (courseId && !user) return <CoursePage courseId={courseId} />;

    if (path === '/signin') {
      // Password and invite links work even if someone is already signed in here
      if (!user || passwordLink) return signIn;
      return <Redirect to={safeNext(new URLSearchParams(window.location.search).get('next')) || '/dashboard'} />;
    }

    if (!user) return <Redirect to={`/signin?next=${encodeURIComponent(path)}`} />;

    // Secure Instructor Portal layout gateway
    if (path.startsWith('/instructor')) {
      return (
        <InstructorRoute user={user}>
          <InstructorPortal user={user} onSignOut={handleSignOut} />
        </InstructorRoute>
      );
    }

    if (courseId) {
      if (missingCourseId === courseId) return <Redirect to="/courses" />;
      if (selectedCourse?.id !== courseId) return <Loader />;
      return (
        <CourseDetail
          course={selectedCourse}
          user={user}
          onBack={handleBackToCatalog}
          isEnrolled={enrolledCourseIds.includes(selectedCourse.id)}
          onEnroll={handleEnrollCourse}
          isCompleted={completedCourseIds.includes(selectedCourse.id)}
          onComplete={handleCompleteCourse}
          syncStatus={syncStatus}
          rawEnrollments={rawEnrollments}
          teachingCourseIds={teachingCourseIds}
          onRefreshEnrollments={async () => {
            try {
              const enrollmentsData = await getEnrollments();
              setEnrolledCourseIds(enrollmentsData.enrollments);
              setCompletedCourseIds(enrollmentsData.completions || []);
              setRawEnrollments(enrollmentsData.rawEnrollments || []);
              setTeachingCourseIds(enrollmentsData.teaching || []);
            } catch (e) {}
          }}
        />
      );
    }

    if (path === '/dashboard') return <Dashboard user={user} onSignOut={handleSignOut} />;
    if (path !== '/workspace') return <Redirect to="/" />;

    return (
      <Courses
        user={user}
        onSignOut={handleSignOut}
        onSelectCourse={handleSelectCourse}
        enrolledCourseIds={enrolledCourseIds}
        teachingCourseIds={teachingCourseIds}
      />
    );
  };

  return (
    <div id="app-viewport-wrapper">
      <Suspense fallback={<Loader />}>{screen()}</Suspense>
    </div>
  );
}
