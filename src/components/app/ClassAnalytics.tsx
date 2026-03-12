'use client';

import { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { useAuthStore, useAppStore } from '@/lib/store';
import {
  Subject,
  Chapter,
  Progress as ProgressType,
  Test,
  TestMarks,
  DisciplineStars,
  User,
  TaughtProgress,
  CustomSubject,
  getPredefinedSubjectsForClasses,
  subscribeToCustomSubjectsForInstitute,
  subscribeToProgressForStudents,
  subscribeToTaughtProgress,
  getUser,
  SyllabusAssignment
} from '@/lib/firebase-service';
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Users,
  Target,
  AlertTriangle,
  CheckCircle2,
  Clock,
  BookOpen,
  Award,
  Star,
  ChevronDown,
  ChevronRight,
  Lightbulb,
  AlertCircle,
  Loader2,
  RefreshCw
} from 'lucide-react';

interface ClassAnalyticsProps {
  classId: string;
  subjectId: string;
  instituteId?: string;
  students: User[];
  tests: Test[];
  testMarks: TestMarks[];
  disciplineStars: DisciplineStars[];
  getClassName: (classId: string) => string;
  getSubjectName: (subjectId: string) => string;
}

interface TopicAnalytics {
  chapterNo: number;
  chapterName: string;
  topicNo: number;
  topicName: string;
  topicId: string;
  completionRate: number;
  studentCount: number;
  totalStudents: number;
  needsAttention: boolean;
}

interface StudentAnalytics {
  id: string;
  name: string;
  progress: number;
  testAverage: number;
  stars: number;
  status: 'excellent' | 'good' | 'average' | 'needs_attention';
}

export function ClassAnalytics({
  classId,
  subjectId,
  instituteId,
  students,
  tests,
  testMarks,
  disciplineStars,
  getClassName,
  getSubjectName
}: ClassAnalyticsProps) {
  const { user } = useAuthStore();
  const { allProgress, setAllProgress } = useAppStore();

  const [loading, setLoading] = useState(true);
  const [predefinedSubjects, setPredefinedSubjects] = useState<Subject[]>([]);
  const [customSubjects, setCustomSubjects] = useState<CustomSubject[]>([]);
  const [syllabusAssignment, setSyllabusAssignment] = useState<SyllabusAssignment | null>(null);
  const [taughtProgress, setTaughtProgress] = useState<TaughtProgress | null>(null);
  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(new Set());

  // Filter students for this class
  const classStudents = useMemo(() => {
    return students.filter(s => s.classId === classId);
  }, [students, classId]);

  // Load data
  useEffect(() => {
    if (!user?.id || !classId || !subjectId) return;

    let unsubProgress: (() => void) | undefined;
    let unsubTaught: (() => void) | undefined;

    const loadData = async () => {
      try {
        // Load syllabus assignment
        const userData = await getUser(user.id);
        const assignment = userData?.syllabusAssignments?.find(
          sa => sa.classId === classId && sa.subjectId === subjectId
        );
        setSyllabusAssignment(assignment || null);

        if (assignment?.syllabusId) {
          // Load predefined subjects
          const className = getClassName(classId);
          const classNumber = parseInt(className.match(/\d+/)?.[0] || '0');

          if (classNumber > 0) {
            const subjects = await getPredefinedSubjectsForClasses([classNumber]);
            const subject = subjects.find(s =>
              s.id === assignment.syllabusId ||
              s.id === assignment.syllabusId.replace(/_/g, ' ') ||
              s.id === assignment.syllabusId.replace(/ /g, '_')
            );
            if (subject) {
              setPredefinedSubjects([subject]);
            }
          }

          // Subscribe to taught progress
          unsubTaught = subscribeToTaughtProgress(user.id, assignment.syllabusId, (progress) => {
            setTaughtProgress(progress);
          });
        }

        // Subscribe to student progress
        const studentIds = classStudents.map(s => s.id);
        if (studentIds.length > 0) {
          unsubProgress = subscribeToProgressForStudents(studentIds, (progress) => {
            setAllProgress(progress);
          });
        }

      } catch (error) {
        console.error('Error loading analytics data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadData();

    return () => {
      if (unsubProgress) unsubProgress();
      if (unsubTaught) unsubTaught();
    };
  }, [user?.id, classId, subjectId, classStudents]);

  // Calculate topic analytics
  const topicAnalytics = useMemo((): TopicAnalytics[] => {
    if (!predefinedSubjects.length || !classStudents.length) return [];

    const topics: TopicAnalytics[] = [];
    const subject = predefinedSubjects[0];

    subject.chapters?.forEach(chapter => {
      chapter.topics?.forEach(topic => {
        // Calculate completion rate for this topic across all students
        let completedCount = 0;

        classStudents.forEach(student => {
          const studentProgress = allProgress.find(
            p => p.userId === student.id && p.subjectId === subjectId
          );

          if (studentProgress?.items) {
            const topicProgress = studentProgress.items.find(i => i.topicId === topic.id);
            if (topicProgress) {
              // Count as complete if at least lecture and ncert are done
              if (topicProgress.lectureCompleted && topicProgress.ncertCompleted) {
                completedCount++;
              }
            }
          }
        });

        const completionRate = classStudents.length > 0
          ? Math.round((completedCount / classStudents.length) * 100)
          : 0;

        topics.push({
          chapterNo: chapter.chapterNo,
          chapterName: chapter.name,
          topicNo: topic.topicNo,
          topicName: topic.name,
          topicId: topic.id,
          completionRate,
          studentCount: completedCount,
          totalStudents: classStudents.length,
          needsAttention: completionRate < 50
        });
      });
    });

    // Sort by completion rate (lowest first)
    return topics.sort((a, b) => a.completionRate - b.completionRate);
  }, [predefinedSubjects, classStudents, allProgress, subjectId]);

  // Calculate student analytics
  const studentAnalytics = useMemo((): StudentAnalytics[] => {
    return classStudents.map(student => {
      // Calculate progress - use overallProgress which is correctly calculated
      // based on total topics in syllabus (not just started topics)
      const progress = allProgress.find(p => p.userId === student.id && p.subjectId === subjectId);
      let progressPercent = 0;
      
      if (progress) {
        // Use overallProgress directly if available (correctly calculated with total syllabus topics)
        if (progress.overallProgress !== undefined && progress.overallProgress !== null) {
          progressPercent = Math.round(progress.overallProgress);
        } else if (progress.items && progress.items.length > 0) {
          // Fallback: Calculate from items if overallProgress not available
          const totalTopics = progress.totalTopicsCount || progress.items.length;
          let totalProgress = 0;
          progress.items.forEach(item => {
            const completed = [
              item.lectureCompleted,
              item.ncertCompleted,
              item.level1Completed,
              item.level2Completed,
              item.notesCompleted,
            ].filter(Boolean).length;
            totalProgress += (completed / 5) * 100;
          });
          progressPercent = Math.round(totalProgress / totalTopics);
        }
      }

      // Calculate test average
      const studentTestMarks = testMarks.filter(m => m.userId === student.id);
      let testAverage = 0;
      if (studentTestMarks.length > 0) {
        const percentages = studentTestMarks.map(m =>
          m.maxMarks > 0 ? (m.marks / m.maxMarks) * 100 : 0
        );
        testAverage = Math.round(percentages.reduce((a, b) => a + b, 0) / percentages.length);
      }

      // Get stars
      const stars = disciplineStars.find(s => s.userId === student.id)?.stars || 0;

      // Determine status
      let status: StudentAnalytics['status'] = 'average';
      const score = (progressPercent * 0.5) + (testAverage * 0.3) + (stars * 2);
      if (score >= 70) status = 'excellent';
      else if (score >= 50) status = 'good';
      else if (score < 30) status = 'needs_attention';

      return {
        id: student.id,
        name: student.name,
        progress: progressPercent,
        testAverage,
        stars,
        status
      };
    }).sort((a, b) => {
      // Sort by combined score
      const scoreA = (a.progress * 0.5) + (a.testAverage * 0.3) + (a.stars * 2);
      const scoreB = (b.progress * 0.5) + (b.testAverage * 0.3) + (b.stars * 2);
      return scoreB - scoreA;
    });
  }, [classStudents, allProgress, subjectId, testMarks, disciplineStars]);

  // Calculate summary stats
  const summaryStats = useMemo(() => {
    const avgProgress = studentAnalytics.length > 0
      ? Math.round(studentAnalytics.reduce((acc, s) => acc + s.progress, 0) / studentAnalytics.length)
      : 0;

    const avgTestScore = studentAnalytics.length > 0
      ? Math.round(studentAnalytics.reduce((acc, s) => acc + s.testAverage, 0) / studentAnalytics.length)
      : 0;

    const excellentStudents = studentAnalytics.filter(s => s.status === 'excellent').length;
    const needsAttention = studentAnalytics.filter(s => s.status === 'needs_attention').length;

    const topicsNeedingRevision = topicAnalytics.filter(t => t.needsAttention).length;

    // Taught progress
    const taughtTopics = taughtProgress?.items?.filter(i => i.taught).length || 0;
    const totalTopics = taughtProgress?.items?.length || 0;
    const taughtPercent = totalTopics > 0 ? Math.round((taughtTopics / totalTopics) * 100) : 0;

    return {
      totalStudents: classStudents.length,
      avgProgress,
      avgTestScore,
      excellentStudents,
      needsAttention,
      topicsNeedingRevision,
      taughtPercent,
      taughtTopics,
      totalTopics
    };
  }, [studentAnalytics, topicAnalytics, classStudents, taughtProgress]);

  // Generate recommendations
  const recommendations = useMemo(() => {
    const recs: { type: 'priority' | 'revision' | 'attention'; message: string; action?: string }[] = [];

    // Topics needing revision
    if (summaryStats.topicsNeedingRevision > 0) {
      recs.push({
        type: 'revision',
        message: `${summaryStats.topicsNeedingRevision} topics have less than 50% student completion`,
        action: 'Consider revising these topics before moving ahead'
      });
    }

    // Students needing attention
    if (summaryStats.needsAttention > 0) {
      recs.push({
        type: 'attention',
        message: `${summaryStats.needsAttention} student(s) need immediate attention`,
        action: 'Schedule extra doubt sessions or provide additional resources'
      });
    }

    // Teaching pace
    if (summaryStats.taughtPercent > summaryStats.avgProgress + 20) {
      recs.push({
        type: 'priority',
        message: 'Students are falling behind your teaching pace',
        action: 'Slow down and ensure students complete their NCERT and lecture tasks'
      });
    }

    // Test performance
    if (summaryStats.avgTestScore < 50 && tests.length > 0) {
      recs.push({
        type: 'priority',
        message: 'Average test score is below 50%',
        action: 'Review weak areas and conduct remedial sessions'
      });
    }

    // Positive reinforcement
    if (summaryStats.excellentStudents > summaryStats.totalStudents * 0.3) {
      recs.push({
        type: 'revision',
        message: `${summaryStats.excellentStudents} students are performing excellently!`,
        action: 'Consider assigning advanced problems or peer tutoring'
      });
    }

    return recs;
  }, [summaryStats, tests.length]);

  const toggleChapter = (chapterId: string) => {
    const newExpanded = new Set(expandedChapters);
    if (newExpanded.has(chapterId)) {
      newExpanded.delete(chapterId);
    } else {
      newExpanded.add(chapterId);
    }
    setExpandedChapters(newExpanded);
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="py-8 text-center">
          <Loader2 className="w-8 h-8 mx-auto animate-spin text-purple-600 mb-4" />
          <p className="text-muted-foreground">Loading analytics...</p>
        </CardContent>
      </Card>
    );
  }

  if (!syllabusAssignment) {
    return (
      <Card className="border-orange-200 bg-orange-50">
        <CardContent className="py-8 text-center">
          <BookOpen className="w-12 h-12 mx-auto text-orange-400 mb-4" />
          <h3 className="text-lg font-semibold text-orange-800 mb-2">No Syllabus Assigned</h3>
          <p className="text-muted-foreground">
            Assign a syllabus to this class in the Syllabus tab to see analytics.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (classStudents.length === 0) {
    return (
      <Card className="border-blue-200 bg-blue-50">
        <CardContent className="py-8 text-center">
          <Users className="w-12 h-12 mx-auto text-blue-400 mb-4" />
          <h3 className="text-lg font-semibold text-blue-800 mb-2">No Students Yet</h3>
          <p className="text-muted-foreground">
            Add students to this class to see analytics and insights.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Users className="w-5 h-5 text-purple-600" />
              <span className="text-sm text-muted-foreground">Students</span>
            </div>
            <p className="text-2xl font-bold text-purple-700">{summaryStats.totalStudents}</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp className="w-5 h-5 text-blue-600" />
              <span className="text-sm text-muted-foreground">Avg Progress</span>
            </div>
            <p className="text-2xl font-bold text-blue-700">{summaryStats.avgProgress}%</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Target className="w-5 h-5 text-green-600" />
              <span className="text-sm text-muted-foreground">Avg Test Score</span>
            </div>
            <p className="text-2xl font-bold text-green-700">{summaryStats.avgTestScore}%</p>
          </CardContent>
        </Card>

        <Card className={`bg-gradient-to-br ${
          summaryStats.needsAttention > 0
            ? 'from-red-50 to-red-100 border-red-200'
            : 'from-emerald-50 to-emerald-100 border-emerald-200'
        }`}>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <AlertCircle className={`w-5 h-5 ${summaryStats.needsAttention > 0 ? 'text-red-600' : 'text-emerald-600'}`} />
              <span className="text-sm text-muted-foreground">Need Attention</span>
            </div>
            <p className={`text-2xl font-bold ${summaryStats.needsAttention > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
              {summaryStats.needsAttention}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Teaching vs Student Progress Gap */}
      <Card className="border-purple-200">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-purple-600" />
            Teaching vs Student Progress
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm">Your Teaching Progress</span>
                <span className="font-bold text-purple-600">{summaryStats.taughtPercent}%</span>
              </div>
              <Progress value={summaryStats.taughtPercent} className="h-3" />
              <p className="text-xs text-muted-foreground mt-1">
                {summaryStats.taughtTopics} of {summaryStats.totalTopics} topics taught
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm">Average Student Completion</span>
                <span className="font-bold text-blue-600">{summaryStats.avgProgress}%</span>
              </div>
              <Progress value={summaryStats.avgProgress} className="h-3 bg-blue-100 [&>div]:bg-blue-500" />
              <p className="text-xs text-muted-foreground mt-1">
                Students completing lecture + NCERT
              </p>
            </div>

            {summaryStats.taughtPercent > summaryStats.avgProgress + 15 && (
              <div className="p-3 bg-orange-50 border border-orange-200 rounded-lg">
                <p className="text-sm text-orange-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  Students are {summaryStats.taughtPercent - summaryStats.avgProgress}% behind your teaching pace
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Recommendations */}
      {recommendations.length > 0 && (
        <Card className="border-amber-200 bg-amber-50">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <Lightbulb className="w-5 h-5 text-amber-600" />
              Recommendations
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {recommendations.map((rec, index) => (
                <div
                  key={index}
                  className={`p-3 rounded-lg border ${
                    rec.type === 'priority'
                      ? 'bg-red-50 border-red-200'
                      : rec.type === 'attention'
                        ? 'bg-orange-50 border-orange-200'
                        : 'bg-blue-50 border-blue-200'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {rec.type === 'priority' && <AlertCircle className="w-5 h-5 text-red-600 mt-0.5" />}
                    {rec.type === 'attention' && <AlertTriangle className="w-5 h-5 text-orange-600 mt-0.5" />}
                    {rec.type === 'revision' && <RefreshCw className="w-5 h-5 text-blue-600 mt-0.5" />}
                    <div>
                      <p className="font-medium">{rec.message}</p>
                      {rec.action && (
                        <p className="text-sm text-muted-foreground mt-1">{rec.action}</p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Topics Needing Revision */}
      {topicAnalytics.filter(t => t.needsAttention).length > 0 && (
        <Card className="border-orange-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <RefreshCw className="w-5 h-5 text-orange-600" />
              Topics Needing Revision
              <Badge variant="secondary" className="ml-2">
                {topicAnalytics.filter(t => t.needsAttention).length}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {topicAnalytics.filter(t => t.needsAttention).slice(0, 10).map((topic) => (
                <div
                  key={topic.topicId}
                  className="flex items-center justify-between p-3 bg-orange-50 rounded-lg border border-orange-200"
                >
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Ch {topic.chapterNo}: {topic.chapterName}
                    </p>
                    <p className="font-medium">
                      Topic {topic.topicNo}: {topic.topicName}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold text-orange-600">{topic.completionRate}%</p>
                    <p className="text-xs text-muted-foreground">
                      {topic.studentCount}/{topic.totalStudents} students
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Student Performance */}
      <Card className="border-purple-200">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg flex items-center gap-2">
            <Award className="w-5 h-5 text-purple-600" />
            Student Performance
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {studentAnalytics.map((student, index) => (
              <div
                key={student.id}
                className={`p-3 rounded-lg border ${
                  student.status === 'excellent'
                    ? 'bg-green-50 border-green-200'
                    : student.status === 'good'
                      ? 'bg-blue-50 border-blue-200'
                      : student.status === 'needs_attention'
                        ? 'bg-red-50 border-red-200'
                        : 'bg-gray-50 border-gray-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold ${
                      index < 3 ? 'bg-yellow-500' : 'bg-gray-400'
                    }`}>
                      {index + 1}
                    </div>
                    <div>
                      <p className="font-medium">{student.name}</p>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <TrendingUp className="w-3 h-3" />
                          {student.progress}%
                        </span>
                        <span className="flex items-center gap-1">
                          <Target className="w-3 h-3" />
                          {student.testAverage}%
                        </span>
                        <span className="flex items-center gap-1">
                          <Star className="w-3 h-3 text-yellow-500" />
                          {student.stars}
                        </span>
                      </div>
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      student.status === 'excellent'
                        ? 'bg-green-100 text-green-700'
                        : student.status === 'good'
                          ? 'bg-blue-100 text-blue-700'
                          : student.status === 'needs_attention'
                            ? 'bg-red-100 text-red-700'
                            : ''
                    }
                  >
                    {student.status === 'excellent' && '⭐ Excellent'}
                    {student.status === 'good' && '👍 Good'}
                    {student.status === 'average' && '📊 Average'}
                    {student.status === 'needs_attention' && '⚠️ Needs Help'}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* All Topics Completion */}
      <Card className="border-purple-200">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-purple-600" />
            Topic-wise Completion
          </CardTitle>
        </CardHeader>
        <CardContent>
          {predefinedSubjects[0]?.chapters?.map((chapter) => {
            const chapterTopics = topicAnalytics.filter(t => t.chapterNo === chapter.chapterNo);
            const avgCompletion = chapterTopics.length > 0
              ? Math.round(chapterTopics.reduce((acc, t) => acc + t.completionRate, 0) / chapterTopics.length)
              : 0;

            return (
              <div key={chapter.id} className="mb-2">
                <button
                  className="w-full flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100"
                  onClick={() => toggleChapter(chapter.id)}
                >
                  <div className="flex items-center gap-3">
                    {expandedChapters.has(chapter.id) ? (
                      <ChevronDown className="w-4 h-4 text-gray-500" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-gray-500" />
                    )}
                    <span className="font-medium">
                      Ch {chapter.chapterNo}: {chapter.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`text-sm font-bold ${
                      avgCompletion >= 80 ? 'text-green-600' :
                      avgCompletion >= 50 ? 'text-yellow-600' :
                      'text-red-600'
                    }`}>
                      {avgCompletion}% avg
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {chapterTopics.length} topics
                    </span>
                  </div>
                </button>

                {expandedChapters.has(chapter.id) && (
                  <div className="ml-6 mt-2 space-y-1">
                    {chapterTopics.map((topic) => (
                      <div
                        key={topic.topicId}
                        className="flex items-center justify-between p-2 bg-white rounded border"
                      >
                        <span className="text-sm">
                          {topic.topicNo}. {topic.topicName}
                        </span>
                        <div className="flex items-center gap-2">
                          <div className="w-20 h-2 bg-gray-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${
                                topic.completionRate >= 80 ? 'bg-green-500' :
                                topic.completionRate >= 50 ? 'bg-yellow-500' :
                                'bg-red-500'
                              }`}
                              style={{ width: `${topic.completionRate}%` }}
                            />
                          </div>
                          <span className="text-xs text-muted-foreground w-10 text-right">
                            {topic.completionRate}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
