'use client';

import { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { 
  User, 
  Users, 
  ChevronRight, 
  ChevronDown,
  ArrowLeft,
  TrendingUp,
  Trophy,
  BookOpen,
  CheckCircle2,
  Circle,
  BarChart3,
  Award,
  Target,
  Clock
} from 'lucide-react';
import { 
  User as UserType, 
  Subject, 
  Progress as ProgressType,
  TaughtProgress,
  Chapter,
  Topic,
  ProgressItem
} from '@/lib/firebase-service';
import { getChapterBadge, getOverallBadge } from '@/lib/badges';

// View types
type ViewType = 'overview' | 'studentDetail' | 'chapterComparison';

// Student progress data with computed values
interface StudentProgressData {
  student: UserType;
  progress: ProgressType | undefined;
  overallProgress: number;
  chapterProgressData: ChapterProgressData[];
  badgeCounts: { king: number; warrior: number; scout: number; locked: number };
  completedTopics: number;
  totalTopics: number;
  completedChapters: number;
  totalChapters: number;
  lastActivityDate: Date | null;
}

interface ChapterProgressData {
  chapter: Chapter;
  progress: number;
  badge: { id: string; name: string; icon: string; color: string; bgColor: string; threshold: number };
  topics: TopicProgressData[];
  taughtProgress: number; // Teacher's progress for this chapter
}

interface TopicProgressData {
  topic: Topic;
  progressItem: ProgressItem | undefined;
  completionPercent: number;
}

interface StudentProgressTrackerProps {
  students: UserType[];
  allProgress: ProgressType[];
  subject: Subject | null;
  taughtProgress: TaughtProgress | null;
  onProgressUpdate?: (studentId: string, topicId: string, field: string, value: boolean) => void;
}

export function StudentProgressTracker({
  students,
  allProgress,
  subject,
  taughtProgress,
  onProgressUpdate
}: StudentProgressTrackerProps) {
  const { toast } = useToast();
  const [view, setView] = useState<ViewType>('overview');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(new Set());

  const chapters = subject?.chapters || [];

  // Calculate teacher's progress per chapter
  const teacherChapterProgress = useMemo(() => {
    if (!taughtProgress || !chapters.length) {
      console.log('[StudentProgressTracker] No taughtProgress or chapters:', { 
        hasTaughtProgress: !!taughtProgress, 
        chaptersCount: chapters.length 
      });
      return new Map<string, number>();
    }
    
    console.log('[StudentProgressTracker] Taught progress items:', taughtProgress.items?.length, 'items');
    console.log('[StudentProgressTracker] Taught progress sample:', taughtProgress.items?.slice(0, 5));
    console.log('[StudentProgressTracker] Chapter topic IDs sample:', chapters[0]?.topics?.slice(0, 3)?.map(t => t.id));
    
    const progressMap = new Map<string, number>();
    chapters.forEach(chapter => {
      const chapterTopics = chapter.topics || [];
      const taughtCount = chapterTopics.filter(topic => 
        taughtProgress.items.some(item => item.topicId === topic.id && item.taught)
      ).length;
      const percent = chapterTopics.length > 0 ? Math.round((taughtCount / chapterTopics.length) * 100) : 0;
      console.log(`[StudentProgressTracker] Chapter ${chapter.chapterNo}: ${taughtCount}/${chapterTopics.length} = ${percent}%`);
      progressMap.set(chapter.id, percent);
    });
    return progressMap;
  }, [taughtProgress, chapters]);

  // Calculate total topics in subject
  const totalTopicsInSubject = useMemo(() => {
    return chapters.reduce((sum, ch) => sum + (ch.topics?.length || 0), 0);
  }, [chapters]);

  // Calculate progress data for all students
  const studentsProgressData = useMemo(() => {
    return students.map(student => {
      const progress = allProgress.find(p => p.userId === student.id);
      
      // Calculate chapter-wise progress
      const chapterProgressData: ChapterProgressData[] = chapters.map(chapter => {
        const chapterTopics = chapter.topics || [];
        
        // Get progress items for this chapter
        const topicsData: TopicProgressData[] = chapterTopics.map(topic => {
          const progressItem = progress?.items.find(item => item.topicId === topic.id);
          return {
            topic,
            progressItem,
            completionPercent: progressItem ? 
              [
                progressItem.lectureCompleted,
                progressItem.ncertCompleted,
                progressItem.level1Completed,
                progressItem.level2Completed,
                progressItem.notesCompleted
              ].filter(Boolean).length * 20 : 0
          };
        });

        // Calculate chapter progress
        const totalProgress = topicsData.reduce((sum, t) => sum + t.completionPercent, 0);
        const chapterProgress = chapterTopics.length > 0 ? totalProgress / chapterTopics.length : 0;
        const badge = getChapterBadge(chapterProgress);
        const taughtProgress = teacherChapterProgress.get(chapter.id) || 0;

        return {
          chapter,
          progress: chapterProgress,
          badge,
          topics: topicsData,
          taughtProgress
        };
      });

      // Calculate overall progress (accurate - based on all topics)
      let totalProgressSum = 0;
      let topicsWithProgress = 0;
      chapterProgressData.forEach(cp => {
        cp.topics.forEach(t => {
          totalProgressSum += t.completionPercent;
          topicsWithProgress++;
        });
      });
      const overallProgress = topicsWithProgress > 0 ? totalProgressSum / topicsWithProgress : 0;

      // Count badges
      const badgeCounts = { king: 0, warrior: 0, scout: 0, locked: 0 };
      chapterProgressData.forEach(cp => {
        badgeCounts[cp.badge.id as keyof typeof badgeCounts]++;
      });

      // Count completed topics and chapters
      let completedTopics = 0;
      chapterProgressData.forEach(cp => {
        completedTopics += cp.topics.filter(t => t.completionPercent === 100).length;
      });

      const completedChapters = chapterProgressData.filter(cp => cp.progress === 100).length;

      // Get last activity date (approximate from progress update time)
      const lastActivityDate = progress?.updatedAt || null;

      return {
        student,
        progress,
        overallProgress,
        chapterProgressData,
        badgeCounts,
        completedTopics,
        totalTopics: totalTopicsInSubject,
        completedChapters,
        totalChapters: chapters.length,
        lastActivityDate
      };
    });
  }, [students, allProgress, chapters, teacherChapterProgress, totalTopicsInSubject]);

  // Get selected student data
  const selectedStudentData = useMemo(() => {
    return studentsProgressData.find(s => s.student.id === selectedStudentId);
  }, [studentsProgressData, selectedStudentId]);

  // Get chapter comparison data
  const chapterComparisonData = useMemo(() => {
    if (!selectedChapterId) return null;
    
    const chapter = chapters.find(c => c.id === selectedChapterId);
    if (!chapter) return null;

    const studentData = studentsProgressData.map(sd => {
      const chapterProgress = sd.chapterProgressData.find(cp => cp.chapter.id === selectedChapterId);
      return {
        student: sd.student,
        progress: chapterProgress?.progress || 0,
        badge: chapterProgress?.badge || getChapterBadge(0),
        taughtProgress: chapterProgress?.taughtProgress || 0,
        behindTeacher: (chapterProgress?.taughtProgress || 0) - (chapterProgress?.progress || 0)
      };
    });

    return {
      chapter,
      teacherProgress: teacherChapterProgress.get(selectedChapterId) || 0,
      students: studentData.sort((a, b) => b.progress - a.progress)
    };
  }, [selectedChapterId, chapters, studentsProgressData, teacherChapterProgress]);

  // Handle view student detail
  const handleViewStudent = (studentId: string) => {
    setSelectedStudentId(studentId);
    setView('studentDetail');
  };

  // Handle view chapter comparison
  const handleViewChapterComparison = (chapterId: string) => {
    setSelectedChapterId(chapterId);
    setView('chapterComparison');
  };

  // Handle back navigation
  const handleBack = () => {
    if (view === 'studentDetail' || view === 'chapterComparison') {
      setView('overview');
      setSelectedStudentId(null);
      setSelectedChapterId(null);
    }
  };

  // Toggle chapter expansion
  const toggleChapter = (chapterId: string) => {
    const newExpanded = new Set(expandedChapters);
    if (newExpanded.has(chapterId)) {
      newExpanded.delete(chapterId);
    } else {
      newExpanded.add(chapterId);
    }
    setExpandedChapters(newExpanded);
  };

  // Get status for student progress
  const getStudentStatus = (studentProgress: number, teacherProgress: number): { label: string; color: string } => {
    const diff = teacherProgress - studentProgress;
    if (diff <= 5) return { label: 'Excellent', color: 'text-green-600' };
    if (diff <= 15) return { label: 'On Track', color: 'text-blue-600' };
    if (diff <= 30) return { label: 'Needs Help', color: 'text-yellow-600' };
    return { label: 'Behind', color: 'text-red-600' };
  };

  // Format last active
  const formatLastActive = (date: Date | null): string => {
    if (!date) return 'Never';
    const now = new Date();
    const diff = now.getTime() - new Date(date).getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    if (hours < 1) return 'Just now';
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  // ===== RENDER =====
  return (
    <div className="space-y-4">
      {/* Header with Back Button */}
      {view !== 'overview' && (
        <Button variant="ghost" onClick={handleBack} className="mb-2 min-h-[44px]">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Overview
        </Button>
      )}

      {/* View Title */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg sm:text-xl font-bold flex items-center gap-2">
          {view === 'overview' && (
            <>
              <Users className="w-5 h-5 text-purple-600" />
              Student Progress Overview
            </>
          )}
          {view === 'studentDetail' && selectedStudentData && (
            <>
              <User className="w-5 h-5 text-purple-600" />
              {selectedStudentData.student.name}
            </>
          )}
          {view === 'chapterComparison' && chapterComparisonData && (
            <>
              <BookOpen className="w-5 h-5 text-purple-600" />
              {chapterComparisonData.chapter.name}
            </>
          )}
        </h2>
        <Badge variant="secondary">
          {students.length} Students
        </Badge>
      </div>

      <AnimatePresence mode="wait">
        {/* ===== LEVEL 1: OVERVIEW ===== */}
        {view === 'overview' && (
          <motion.div
            key="overview"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-4"
          >
            {/* Quick Stats */}
            <Card className="bg-gradient-to-r from-purple-50 to-blue-50">
              <CardContent className="p-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
                  <div>
                    <p className="text-2xl font-bold text-purple-600">{students.length}</p>
                    <p className="text-xs text-muted-foreground">Total Students</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-green-600">
                      {studentsProgressData.filter(s => s.overallProgress >= 75).length}
                    </p>
                    <p className="text-xs text-muted-foreground">75%+ Progress</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-yellow-600">
                      {studentsProgressData.filter(s => s.overallProgress >= 40 && s.overallProgress < 75).length}
                    </p>
                    <p className="text-xs text-muted-foreground">40-75% Progress</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-red-600">
                      {studentsProgressData.filter(s => s.overallProgress < 40).length}
                    </p>
                    <p className="text-xs text-muted-foreground">Needs Attention</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Student Cards */}
            {studentsProgressData.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center">
                  <Users className="w-12 h-12 mx-auto text-gray-400 mb-4" />
                  <p className="text-muted-foreground">No students found</p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {studentsProgressData.map((data, index) => {
                  const teacherProgress = taughtProgress?.overallProgress || 0;
                  const status = getStudentStatus(data.overallProgress, teacherProgress);
                  const currentBadge = getOverallBadge(data.overallProgress);
                  
                  return (
                    <motion.div
                      key={data.student.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.05 }}
                    >
                      <Card 
                        className="cursor-pointer hover:shadow-lg hover:border-purple-300 transition-all overflow-hidden"
                        onClick={() => handleViewStudent(data.student.id)}
                      >
                        {/* Progress bar at top */}
                        <div className="h-1.5 bg-gray-200">
                          <div 
                            className={`h-full transition-all ${
                              data.overallProgress >= 75 ? 'bg-green-500' :
                              data.overallProgress >= 40 ? 'bg-yellow-500' : 'bg-red-500'
                            }`}
                            style={{ width: `${data.overallProgress}%` }}
                          />
                        </div>

                        <CardContent className="p-4">
                          {/* Student Header */}
                          <div className="flex items-start justify-between mb-3">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center">
                                <User className="w-5 h-5 text-purple-600" />
                              </div>
                              <div>
                                <p className="font-semibold truncate max-w-[150px]">{data.student.name}</p>
                                <p className="text-xs text-muted-foreground">{formatLastActive(data.lastActivityDate)}</p>
                              </div>
                            </div>
                            <Badge className={`${status.color} bg-transparent border`} variant="outline">
                              {status.label}
                            </Badge>
                          </div>

                          {/* Overall Progress */}
                          <div className="mb-3">
                            <div className="flex justify-between text-sm mb-1">
                              <span className="text-muted-foreground">Overall Progress</span>
                              <span className="font-bold">{Math.round(data.overallProgress)}%</span>
                            </div>
                            <Progress value={data.overallProgress} className="h-2" />
                          </div>

                          {/* Stats Row */}
                          <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                            <div className="bg-gray-50 rounded p-2">
                              <p className="text-muted-foreground">Chapters</p>
                              <p className="font-semibold">{data.completedChapters}/{data.totalChapters}</p>
                            </div>
                            <div className="bg-gray-50 rounded p-2">
                              <p className="text-muted-foreground">Topics</p>
                              <p className="font-semibold">{data.completedTopics}/{data.totalTopics}</p>
                            </div>
                          </div>

                          {/* Badges */}
                          <div className="flex items-center gap-2 mb-3">
                            <span className="text-xs text-muted-foreground">Badges:</span>
                            <div className="flex gap-1">
                              {data.badgeCounts.king > 0 && (
                                <Badge className="bg-purple-100 text-purple-700" variant="secondary">
                                  👑 {data.badgeCounts.king}
                                </Badge>
                              )}
                              {data.badgeCounts.warrior > 0 && (
                                <Badge className="bg-blue-100 text-blue-700" variant="secondary">
                                  🛡️ {data.badgeCounts.warrior}
                                </Badge>
                              )}
                              {data.badgeCounts.scout > 0 && (
                                <Badge className="bg-amber-100 text-amber-700" variant="secondary">
                                  🗡️ {data.badgeCounts.scout}
                                </Badge>
                              )}
                            </div>
                          </div>

                          {/* Comparison with Teacher */}
                          {taughtProgress && (
                            <div className="pt-3 border-t">
                              <p className="text-xs text-muted-foreground mb-1">vs Your Teaching Progress</p>
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                                  <div className="h-full bg-purple-500 relative">
                                    <div 
                                      className="absolute h-full bg-purple-300"
                                      style={{ width: `${(data.overallProgress / (teacherProgress || 1)) * 100}%`, maxWidth: '100%' }}
                                    />
                                  </div>
                                </div>
                                <span className="text-xs">
                                  {Math.round(data.overallProgress)}% / {Math.round(teacherProgress)}%
                                </span>
                              </div>
                            </div>
                          )}

                          {/* View Details Button */}
                          <Button variant="ghost" className="w-full mt-3 min-h-[44px] text-purple-600">
                            View Details <ChevronRight className="w-4 h-4 ml-1" />
                          </Button>
                        </CardContent>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
            )}

            {/* Chapter Quick View */}
            {chapters.length > 0 && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-purple-600" />
                    Chapter Comparison View
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">Click a chapter to compare all students</p>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
                    {chapters.slice(0, 10).map(chapter => {
                      const teacherProg = teacherChapterProgress.get(chapter.id) || 0;
                      return (
                        <Button
                          key={chapter.id}
                          variant="outline"
                          className="h-auto py-3 flex flex-col items-center gap-1 min-h-[44px]"
                          onClick={() => handleViewChapterComparison(chapter.id)}
                        >
                          <span className="text-xs text-muted-foreground">Ch {chapter.chapterNo}</span>
                          <span className="text-sm font-medium truncate w-full text-center">{chapter.name}</span>
                          <span className="text-xs">{teacherProg}% taught</span>
                        </Button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}
          </motion.div>
        )}

        {/* ===== LEVEL 2: STUDENT DETAIL ===== */}
        {view === 'studentDetail' && selectedStudentData && (
          <motion.div
            key="studentDetail"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-4"
          >
            {/* Student Summary Card */}
            <Card className="bg-gradient-to-r from-purple-50 to-white">
              <CardContent className="p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center">
                      <User className="w-6 h-6 text-purple-600" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-lg">{selectedStudentData.student.name}</h3>
                      <p className="text-sm text-muted-foreground">
                        {selectedStudentData.completedChapters}/{selectedStudentData.totalChapters} chapters | {selectedStudentData.completedTopics}/{selectedStudentData.totalTopics} topics
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-center">
                      <p className="text-2xl font-bold text-purple-600">{Math.round(selectedStudentData.overallProgress)}%</p>
                      <p className="text-xs text-muted-foreground">Overall</p>
                    </div>
                    <div className="flex gap-1">
                      <Badge className="bg-purple-100 text-purple-700">👑 {selectedStudentData.badgeCounts.king}</Badge>
                      <Badge className="bg-blue-100 text-blue-700">🛡️ {selectedStudentData.badgeCounts.warrior}</Badge>
                      <Badge className="bg-amber-100 text-amber-700">🗡️ {selectedStudentData.badgeCounts.scout}</Badge>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Chapter-wise Progress */}
            <div className="space-y-3">
              {selectedStudentData.chapterProgressData.map((cp, index) => {
                const isExpanded = expandedChapters.has(cp.chapter.id);
                const status = getStudentStatus(cp.progress, cp.taughtProgress);
                
                return (
                  <motion.div
                    key={cp.chapter.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                  >
                    <Card className="overflow-hidden">
                      {/* Chapter Header */}
                      <div 
                        className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50"
                        onClick={() => toggleChapter(cp.chapter.id)}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {isExpanded ? (
                            <ChevronDown className="w-5 h-5 text-gray-500 shrink-0" />
                          ) : (
                            <ChevronRight className="w-5 h-5 text-gray-500 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="text-xs shrink-0">
                                Ch {cp.chapter.chapterNo}
                              </Badge>
                              <span className="font-medium truncate">{cp.chapter.name}</span>
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                              {cp.topics.filter(t => t.completionPercent === 100).length}/{cp.topics.length} topics complete
                            </p>
                          </div>
                        </div>
                        
                        <div className="flex items-center gap-4 shrink-0">
                          {/* Badge */}
                          <Badge className={`${cp.badge.bgColor} ${cp.badge.color}`}>
                            {cp.badge.icon} {cp.badge.name}
                          </Badge>
                          
                          {/* Progress */}
                          <div className="w-24 hidden sm:block">
                            <Progress value={cp.progress} className="h-2" />
                          </div>
                          <span className="font-bold w-12 text-right">{Math.round(cp.progress)}%</span>
                          
                          {/* Compare button */}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="min-h-[44px]"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleViewChapterComparison(cp.chapter.id);
                            }}
                          >
                            <Users className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>

                      {/* Expanded Topic Details */}
                      {isExpanded && (
                        <div className="border-t bg-gray-50 p-4">
                          {/* Comparison bar */}
                          <div className="mb-4 p-3 bg-white rounded-lg">
                            <div className="flex justify-between text-xs mb-2">
                              <span>Student Progress</span>
                              <span>Teacher Progress</span>
                            </div>
                            <div className="relative h-4 bg-gray-200 rounded-full overflow-hidden">
                              <div 
                                className="absolute h-full bg-purple-400"
                                style={{ width: `${cp.taughtProgress}%` }}
                              />
                              <div 
                                className="absolute h-full bg-purple-600"
                                style={{ width: `${cp.progress}%` }}
                              />
                            </div>
                            <div className="flex justify-between text-xs mt-1">
                              <span className="text-purple-600">{Math.round(cp.progress)}%</span>
                              <span className="text-purple-400">{Math.round(cp.taughtProgress)}% taught</span>
                            </div>
                          </div>

                          {/* Topics list */}
                          <div className="space-y-2">
                            {cp.topics.map(t => (
                              <div 
                                key={t.topic.id}
                                className="flex items-center justify-between p-2 bg-white rounded-lg"
                              >
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  <span className="text-xs text-muted-foreground w-8 shrink-0">
                                    {t.topic.topicNo}.
                                  </span>
                                  <span className="text-sm truncate">{t.topic.name}</span>
                                </div>
                                
                                {/* Milestone checkboxes */}
                                <div className="flex items-center gap-1 shrink-0">
                                  {['lectureCompleted', 'ncertCompleted', 'level1Completed', 'level2Completed', 'notesCompleted'].map((field, i) => {
                                    const isComplete = t.progressItem?.[field as keyof ProgressItem] as boolean;
                                    const labels = ['L', 'N', '1', '2', '✓'];
                                    return (
                                      <span
                                        key={field}
                                        className={`w-6 h-6 rounded flex items-center justify-center text-xs ${
                                          isComplete ? 'bg-green-500 text-white' : 'bg-gray-200 text-gray-500'
                                        }`}
                                      >
                                        {labels[i]}
                                      </span>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </Card>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        )}

        {/* ===== LEVEL 3: CHAPTER COMPARISON ===== */}
        {view === 'chapterComparison' && chapterComparisonData && (
          <motion.div
            key="chapterComparison"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-4"
          >
            {/* Chapter Info */}
            <Card className="bg-gradient-to-r from-blue-50 to-white">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center">
                    <BookOpen className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Chapter {chapterComparisonData.chapter.chapterNo}</p>
                    <h3 className="font-semibold">{chapterComparisonData.chapter.name}</h3>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Comparison Table */}
            <Card>
              <CardContent className="p-0">
                {/* Mobile scroll hint */}
                <p className="text-xs text-muted-foreground p-3 border-b md:hidden">
                  ← Swipe to see more →
                </p>
                
                <div className="overflow-x-auto" style={{ WebkitOverflowScrolling: 'touch' }}>
                  <table className="w-full text-sm min-w-[600px]">
                    <thead>
                      <tr className="border-b bg-gray-50">
                        <th className="text-left py-3 px-4 sticky left-0 bg-gray-50 z-10">Student</th>
                        <th className="text-center py-3 px-4">Progress</th>
                        <th className="text-center py-3 px-4">Badge</th>
                        <th className="text-center py-3 px-4">Behind You</th>
                        <th className="text-center py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Teacher row */}
                      <tr className="border-b bg-purple-50">
                        <td className="py-3 px-4 sticky left-0 bg-purple-50 z-10 font-medium">
                          <div className="flex items-center gap-2">
                            <Award className="w-4 h-4 text-purple-600" />
                            Your Teaching
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center gap-2 justify-center">
                            <Progress value={chapterComparisonData.teacherProgress} className="w-20 h-2" />
                            <span className="font-bold">{chapterComparisonData.teacherProgress}%</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">-</td>
                        <td className="py-3 px-4 text-center">-</td>
                        <td className="py-3 px-4 text-center">-</td>
                      </tr>
                      
                      {/* Student rows */}
                      {chapterComparisonData.students.map((s, index) => {
                        const status = getStudentStatus(s.progress, s.taughtProgress);
                        const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : null;
                        
                        return (
                          <tr 
                            key={s.student.id} 
                            className="border-b hover:bg-gray-50 cursor-pointer"
                            onClick={() => handleViewStudent(s.student.id)}
                          >
                            <td className="py-3 px-4 sticky left-0 bg-white z-10">
                              <div className="flex items-center gap-2">
                                {medal && <span>{medal}</span>}
                                <span className="font-medium">{s.student.name}</span>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <div className="flex items-center gap-2 justify-center">
                                <Progress value={s.progress} className="w-20 h-2" />
                                <span className="font-bold">{Math.round(s.progress)}%</span>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <Badge className={`${s.badge.bgColor} ${s.badge.color}`}>
                                {s.badge.icon}
                              </Badge>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span className={s.behindTeacher > 20 ? 'text-red-600 font-medium' : ''}>
                                -{Math.round(s.behindTeacher)}%
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <Badge variant="outline" className={status.color}>
                                {status.label}
                              </Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            {/* Legend */}
            <Card>
              <CardContent className="p-4">
                <h4 className="text-sm font-medium mb-2">Status Legend</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded bg-green-500"></span>
                    <span>Excellent (within 5%)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded bg-blue-500"></span>
                    <span>On Track (within 15%)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded bg-yellow-500"></span>
                    <span>Needs Help (within 30%)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded bg-red-500"></span>
                    <span>Behind (30%+ behind)</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
