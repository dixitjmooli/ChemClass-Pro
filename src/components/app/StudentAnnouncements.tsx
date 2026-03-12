'use client';

import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { useAppStore, useAuthStore } from '@/lib/store';
import {
  Announcement,
  subscribeToAnnouncementsForStudent,
  markAnnouncementComplete,
  unmarkAnnouncementComplete,
  getAnnouncementCompletion
} from '@/lib/firebase-service';
import { 
  BookOpen, 
  CheckCircle2, 
  Circle,
  Clock,
  Home,
  MessageSquare,
  FileWarning,
  Calendar,
  ChevronDown,
  ChevronRight,
  AlertCircle
} from 'lucide-react';

interface StudentAnnouncementsProps {
  classId: string | null;
}

export function StudentAnnouncements({ classId }: StudentAnnouncementsProps) {
  const { user } = useAuthStore();
  const { toast } = useToast();
  
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(false);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Subscribe to announcements
  useEffect(() => {
    if (!classId) {
      return;
    }

    // Use a flag to track if component is still mounted
    let isMounted = true;

    const unsubscribe = subscribeToAnnouncementsForStudent(
      classId,
      (announcementsData) => {
        if (isMounted) {
          setAnnouncements(announcementsData);
        }
      }
    );

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [classId]);

  // Check completion status for each announcement
  useEffect(() => {
    if (!user?.id || announcements.length === 0) return;

    const checkCompletions = async () => {
      const completed = new Set<string>();
      
      for (const announcement of announcements) {
        if (announcement.type === 'homework') {
          const completion = await getAnnouncementCompletion(announcement.id, user.id);
          if (completion) {
            completed.add(announcement.id);
          }
        }
      }
      
      setCompletedIds(completed);
    };

    checkCompletions();
  }, [user?.id, announcements]);

  // Handle mark complete
  const handleMarkComplete = async (announcementId: string) => {
    if (!user) return;

    try {
      await markAnnouncementComplete(announcementId, user.id, user.name);
      setCompletedIds(prev => new Set(prev).add(announcementId));
      toast({
        title: '✅ Marked as Done',
        description: 'Your teacher will be notified'
      });
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive'
      });
    }
  };

  // Handle unmark complete
  const handleUnmarkComplete = async (announcementId: string) => {
    if (!user) return;

    try {
      await unmarkAnnouncementComplete(announcementId, user.id);
      setCompletedIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(announcementId);
        return newSet;
      });
      toast({
        title: 'Marked as Incomplete',
        description: 'Homework marked as not done'
      });
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive'
      });
    }
  };

  // Get type icon and color
  const getTypeInfo = (type: string) => {
    switch (type) {
      case 'homework':
        return { icon: Home, color: 'text-blue-600', bgColor: 'bg-blue-100', label: 'Homework' };
      case 'message':
        return { icon: MessageSquare, color: 'text-green-600', bgColor: 'bg-green-100', label: 'Message' };
      case 'exam_notice':
        return { icon: FileWarning, color: 'text-red-600', bgColor: 'bg-red-100', label: 'Exam Notice' };
      default:
        return { icon: BookOpen, color: 'text-gray-600', bgColor: 'bg-gray-100', label: 'Announcement' };
    }
  };

  // Format date
  const formatDate = (date: Date | undefined) => {
    if (!date) return '';
    return new Date(date).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  };

  // Get days until due
  const getDaysUntilDue = (dueDate: Date | undefined) => {
    if (!dueDate) return null;
    const now = new Date();
    const due = new Date(dueDate);
    const diff = Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    return diff;
  };

  // Group by type
  const groupedAnnouncements = useMemo(() => {
    const groups: Record<string, Announcement[]> = {
      homework: [],
      message: [],
      exam_notice: []
    };
    
    announcements.forEach(a => {
      groups[a.type]?.push(a);
    });
    
    return groups;
  }, [announcements]);

  if (loading) {
    return (
      <Card>
        <CardContent className="py-6 text-center">
          <div className="animate-spin w-6 h-6 border-3 border-purple-600 border-t-transparent rounded-full mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">Loading announcements...</p>
        </CardContent>
      </Card>
    );
  }

  if (!classId) {
    return null;
  }

  if (announcements.length === 0) {
    return (
      <Card>
        <CardContent className="py-6 text-center">
          <BookOpen className="w-10 h-10 mx-auto text-gray-400 mb-3" />
          <p className="text-muted-foreground">No announcements yet</p>
          <p className="text-xs text-muted-foreground mt-1">Your teacher will post homework and messages here</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-purple-600" />
          Homework & Announcements
        </h2>
        <Badge variant="secondary">{announcements.length}</Badge>
      </div>

      {/* Homework Section */}
      {groupedAnnouncements.homework.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-blue-600 flex items-center gap-2">
            <Home className="w-4 h-4" />
            Homework ({groupedAnnouncements.homework.length})
          </h3>
          {groupedAnnouncements.homework.map((announcement) => (
            <AnnouncementCard
              key={announcement.id}
              announcement={announcement}
              isCompleted={completedIds.has(announcement.id)}
              isExpanded={expandedId === announcement.id}
              onToggleExpand={() => setExpandedId(expandedId === announcement.id ? null : announcement.id)}
              onMarkComplete={() => handleMarkComplete(announcement.id)}
              onUnmarkComplete={() => handleUnmarkComplete(announcement.id)}
              getTypeInfo={getTypeInfo}
              formatDate={formatDate}
              getDaysUntilDue={getDaysUntilDue}
            />
          ))}
        </div>
      )}

      {/* Messages Section */}
      {groupedAnnouncements.message.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-green-600 flex items-center gap-2">
            <MessageSquare className="w-4 h-4" />
            Messages ({groupedAnnouncements.message.length})
          </h3>
          {groupedAnnouncements.message.map((announcement) => (
            <AnnouncementCard
              key={announcement.id}
              announcement={announcement}
              isCompleted={false}
              isExpanded={expandedId === announcement.id}
              onToggleExpand={() => setExpandedId(expandedId === announcement.id ? null : announcement.id)}
              onMarkComplete={() => {}}
              onUnmarkComplete={() => {}}
              getTypeInfo={getTypeInfo}
              formatDate={formatDate}
              getDaysUntilDue={getDaysUntilDue}
            />
          ))}
        </div>
      )}

      {/* Exam Notices Section */}
      {groupedAnnouncements.exam_notice.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-red-600 flex items-center gap-2">
            <FileWarning className="w-4 h-4" />
            Exam Notices ({groupedAnnouncements.exam_notice.length})
          </h3>
          {groupedAnnouncements.exam_notice.map((announcement) => (
            <AnnouncementCard
              key={announcement.id}
              announcement={announcement}
              isCompleted={false}
              isExpanded={expandedId === announcement.id}
              onToggleExpand={() => setExpandedId(expandedId === announcement.id ? null : announcement.id)}
              onMarkComplete={() => {}}
              onUnmarkComplete={() => {}}
              getTypeInfo={getTypeInfo}
              formatDate={formatDate}
              getDaysUntilDue={getDaysUntilDue}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// Announcement Card Component
function AnnouncementCard({
  announcement,
  isCompleted,
  isExpanded,
  onToggleExpand,
  onMarkComplete,
  onUnmarkComplete,
  getTypeInfo,
  formatDate,
  getDaysUntilDue
}: {
  announcement: Announcement;
  isCompleted: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onMarkComplete: () => void;
  onUnmarkComplete: () => void;
  getTypeInfo: (type: string) => { icon: any; color: string; bgColor: string; label: string };
  formatDate: (date: Date | undefined) => string;
  getDaysUntilDue: (date: Date | undefined) => number | null;
}) {
  const typeInfo = getTypeInfo(announcement.type);
  const daysUntilDue = getDaysUntilDue(announcement.dueDate);
  const TypeIcon = typeInfo.icon;
  const isOverdue = daysUntilDue !== null && daysUntilDue < 0;

  return (
    <Card className={`overflow-hidden transition-all ${isCompleted ? 'opacity-70' : ''} ${isOverdue && !isCompleted ? 'border-red-300' : ''}`}>
      <div 
        className="p-4 cursor-pointer"
        onClick={onToggleExpand}
      >
        <div className="flex items-start gap-3">
          {isExpanded ? (
            <ChevronDown className="w-5 h-5 text-gray-500 shrink-0 mt-0.5" />
          ) : (
            <ChevronRight className="w-5 h-5 text-gray-500 shrink-0 mt-0.5" />
          )}
          
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <Badge className={`${typeInfo.bgColor} ${typeInfo.color}`}>
                <TypeIcon className="w-3 h-3 mr-1" />
                {typeInfo.label}
              </Badge>
              {isCompleted && (
                <Badge className="bg-green-100 text-green-700">
                  <CheckCircle2 className="w-3 h-3 mr-1" />
                  Done
                </Badge>
              )}
              {isOverdue && !isCompleted && (
                <Badge className="bg-red-100 text-red-700">
                  <AlertCircle className="w-3 h-3 mr-1" />
                  Overdue
                </Badge>
              )}
            </div>
            
            <h3 className={`font-medium ${isCompleted ? 'line-through text-muted-foreground' : ''}`}>
              {announcement.title}
            </h3>
            
            <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
              {announcement.description}
            </p>
            
            <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                {formatDate(announcement.createdAt)}
              </span>
              {announcement.dueDate && (
                <span className={`flex items-center gap-1 ${daysUntilDue !== null && daysUntilDue <= 1 && !isCompleted ? 'text-red-600 font-medium' : ''}`}>
                  <Clock className="w-3 h-3" />
                  Due: {formatDate(announcement.dueDate)}
                  {daysUntilDue !== null && daysUntilDue > 0 && ` (${daysUntilDue} days)`}
                  {daysUntilDue === 0 && ' (Today)'}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Expanded Content */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="border-t px-4 py-3 bg-gray-50">
              <p className="text-sm whitespace-pre-wrap mb-3">{announcement.description}</p>
              
              {/* Mark Complete Button (only for homework) */}
              {announcement.type === 'homework' && (
                <div className="flex gap-2">
                  {isCompleted ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUnmarkComplete();
                      }}
                      className="min-h-[44px]"
                    >
                      <Circle className="w-4 h-4 mr-2" />
                      Mark as Incomplete
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onMarkComplete();
                      }}
                      className="min-h-[44px] bg-green-600 hover:bg-green-700"
                    >
                      <CheckCircle2 className="w-4 h-4 mr-2" />
                      Mark as Done
                    </Button>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}
