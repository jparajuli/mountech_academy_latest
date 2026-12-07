import { useEffect, useState } from 'react';
import { Course } from '../../types';
import { fetchCoursesList } from '../../api';

/** Published courses, straight from the server (never the built-in list). */
export function useCatalog() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchCoursesList()
      .then((res) => setCourses((res.courses || []).filter((c) => !c.isLocked)))
      .catch(() => setError('Courses could not be loaded. Please try again.'))
      .finally(() => setLoading(false));
  }, []);

  return { courses, loading, error };
}
