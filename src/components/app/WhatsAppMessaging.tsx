'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  MessageCircle,
  Send,
  FileText,
  Star,
  ClipboardList,
  Calendar,
  BarChart3,
  ChevronDown,
  Phone,
  X,
} from 'lucide-react';
import {
  WhatsAppTemplates,
  openWhatsApp,
  isValidWhatsAppNumber,
  formatPhoneForWhatsApp,
} from '@/lib/whatsapp';
import type { User } from '@/lib/store';

// Types for WhatsApp message data
interface ProgressReportData {
  studentName: string;
  className: string;
  subjectName: string;
  topicsCompleted: number;
  totalTopics: number;
  progressPercentage: number;
  taughtProgressPercentage: number;
  lastTestScore?: string;
  disciplineStars: number;
  teacherName: string;
  instituteName?: string;
  period: string;
}

interface TestResultData {
  studentName: string;
  testName: string;
  subjectName: string;
  marks: number;
  maxMarks: number;
  percentage: number;
  classAverage?: number;
  rank?: number;
  teacherName: string;
}

interface HomeworkReminderData {
  studentName: string;
  homeworkTitle: string;
  description: string;
  dueDate: string;
  subjectName: string;
  teacherName: string;
}

interface DisciplineUpdateData {
  studentName: string;
  change: number;
  reason: string;
  totalStars: number;
  teacherName: string;
}

interface AbsentNotificationData {
  studentName: string;
  date: string;
  className: string;
  subjectName: string;
  topicMissed?: string;
  teacherName: string;
}

interface WhatsAppButtonProps {
  student: User;
  type: 'progress' | 'test' | 'homework' | 'discipline' | 'absent' | 'custom';
  data: ProgressReportData | TestResultData | HomeworkReminderData | DisciplineUpdateData | AbsentNotificationData | { studentName: string; message: string; teacherName: string };
  className?: string;
  variant?: 'default' | 'outline' | 'ghost';
  size?: 'default' | 'sm' | 'lg' | 'icon';
}

/**
 * Single WhatsApp button for specific message type
 */
export function WhatsAppButton({
  student,
  type,
  data,
  className = '',
  variant = 'outline',
  size = 'sm',
}: WhatsAppButtonProps) {
  if (!student.parentPhone || !isValidWhatsAppNumber(student.parentPhone)) {
    return null;
  }

  const getMessage = () => {
    switch (type) {
      case 'progress':
        return WhatsAppTemplates.progressReport(data as ProgressReportData);
      case 'test':
        return WhatsAppTemplates.testResults(data as TestResultData);
      case 'homework':
        return WhatsAppTemplates.homeworkReminder(data as HomeworkReminderData);
      case 'discipline':
        return WhatsAppTemplates.disciplineUpdate(data as DisciplineUpdateData);
      case 'absent':
        return WhatsAppTemplates.absentNotification(data as AbsentNotificationData);
      case 'custom':
        return WhatsAppTemplates.customMessage(data as { studentName: string; message: string; teacherName: string });
      default:
        return '';
    }
  };

  const getIcon = () => {
    switch (type) {
      case 'progress':
        return <BarChart3 className="w-4 h-4" />;
      case 'test':
        return <FileText className="w-4 h-4" />;
      case 'homework':
        return <ClipboardList className="w-4 h-4" />;
      case 'discipline':
        return <Star className="w-4 h-4" />;
      case 'absent':
        return <Calendar className="w-4 h-4" />;
      case 'custom':
        return <MessageCircle className="w-4 h-4" />;
      default:
        return <MessageCircle className="w-4 h-4" />;
    }
  };

  const getLabel = () => {
    switch (type) {
      case 'progress':
        return 'Progress';
      case 'test':
        return 'Test Result';
      case 'homework':
        return 'Homework';
      case 'discipline':
        return 'Discipline';
      case 'absent':
        return 'Absent';
      case 'custom':
        return 'Message';
      default:
        return 'WhatsApp';
    }
  };

  const handleClick = () => {
    const message = getMessage();
    openWhatsApp(student.parentPhone!, message);
  };

  return (
    <Button
      variant={variant}
      size={size}
      onClick={handleClick}
      className={`bg-green-600 hover:bg-green-700 text-white ${className}`}
    >
      {getIcon()}
      <span className="ml-2 hidden sm:inline">{getLabel()}</span>
    </Button>
  );
}

/**
 * WhatsApp dropdown with all message types
 */
interface WhatsAppDropdownProps {
  student: User;
  teacherName: string;
  className?: string;
  subjectName?: string;
  className2?: string;
  progressPercentage?: number;
  taughtProgressPercentage?: number;
  instituteName?: string;
  totalStars?: number;
  onCustomMessage?: (student: User) => void;
}

export function WhatsAppDropdown({
  student,
  teacherName,
  className = '',
  subjectName = '',
  className2 = '',
  progressPercentage = 0,
  taughtProgressPercentage = 0,
  instituteName = '',
  totalStars = 0,
  onCustomMessage,
}: WhatsAppDropdownProps) {
  if (!student.parentPhone || !isValidWhatsAppNumber(student.parentPhone)) {
    return (
      <Badge variant="outline" className="text-gray-400">
        <Phone className="w-3 h-3 mr-1" />
        No phone
      </Badge>
    );
  }

  const handleProgressReport = () => {
    const data: ProgressReportData = {
      studentName: student.name,
      className: className2,
      subjectName,
      topicsCompleted: 0,
      totalTopics: 0,
      progressPercentage,
      taughtProgressPercentage,
      instituteName,
      disciplineStars: totalStars,
      teacherName,
      period: 'Monthly',
    };
    openWhatsApp(student.parentPhone!, WhatsAppTemplates.progressReport(data));
  };

  const handleCustomMessage = () => {
    if (onCustomMessage) {
      onCustomMessage(student);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="bg-green-50 hover:bg-green-100 text-green-700 border-green-200">
          <MessageCircle className="w-4 h-4 mr-1" />
          WhatsApp
          <ChevronDown className="w-3 h-3 ml-1" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={handleProgressReport}>
          <BarChart3 className="w-4 h-4 mr-2" />
          Progress Report
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleCustomMessage}>
          <MessageCircle className="w-4 h-4 mr-2" />
          Custom Message
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Custom message dialog
 */
interface CustomMessageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  student: User | null;
  teacherName: string;
}

export function CustomMessageDialog({
  open,
  onOpenChange,
  student,
  teacherName,
}: CustomMessageDialogProps) {
  const [message, setMessage] = useState('');

  if (!student) return null;

  const handleSend = () => {
    if (!student.parentPhone || !message.trim()) return;

    const messageData = {
      studentName: student.name,
      message: message.trim(),
      teacherName,
    };

    openWhatsApp(student.parentPhone, WhatsAppTemplates.customMessage(messageData));
    setMessage('');
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-green-600" />
            Send Message to Parent
          </DialogTitle>
          <DialogDescription>
            Send a custom message to {student.name}'s parent via WhatsApp
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="flex items-center gap-2 p-3 bg-gray-50 rounded-lg">
            <span className="text-sm text-muted-foreground">To:</span>
            <span className="font-medium">{student.name}'s Parent</span>
            <span className="text-xs text-muted-foreground ml-auto">
              {student.parentPhone}
            </span>
          </div>
          <div className="space-y-2">
            <Label htmlFor="message">Message</Label>
            <Textarea
              id="message"
              placeholder="Type your message here..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={5}
              className="resize-none"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleSend}
            disabled={!message.trim()}
            className="bg-green-600 hover:bg-green-700"
          >
            <Send className="w-4 h-4 mr-2" />
            Send via WhatsApp
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Student card with WhatsApp actions
 */
interface StudentWhatsAppCardProps {
  student: User;
  teacherName: string;
  className?: string;
  subjectName?: string;
  classNameDisplay?: string;
  progressPercentage?: number;
  taughtProgressPercentage?: number;
  instituteName?: string;
  totalStars?: number;
  testMarks?: { testName: string; marks: number; maxMarks: number }[];
}

export function StudentWhatsAppCard({
  student,
  teacherName,
  className = '',
  subjectName = '',
  classNameDisplay = '',
  progressPercentage = 0,
  taughtProgressPercentage = 0,
  instituteName = '',
  totalStars = 0,
  testMarks = [],
}: StudentWhatsAppCardProps) {
  const [customMessageOpen, setCustomMessageOpen] = useState(false);
  const [selectedTest, setSelectedTest] = useState<{ testName: string; marks: number; maxMarks: number } | null>(null);

  const hasPhone = student.parentPhone && isValidWhatsAppNumber(student.parentPhone);

  return (
    <>
      <Card className={`${className}`}>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">{student.name}</CardTitle>
            {hasPhone ? (
              <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                <Phone className="w-3 h-3 mr-1" />
                {student.parentPhone}
              </Badge>
            ) : (
              <Badge variant="outline" className="text-gray-400">
                No phone
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            <WhatsAppDropdown
              student={student}
              teacherName={teacherName}
              className={className}
              subjectName={subjectName}
              className2={classNameDisplay}
              progressPercentage={progressPercentage}
              taughtProgressPercentage={taughtProgressPercentage}
              instituteName={instituteName}
              totalStars={totalStars}
              onCustomMessage={() => setCustomMessageOpen(true)}
            />
          </div>
        </CardContent>
      </Card>

      <CustomMessageDialog
        open={customMessageOpen}
        onOpenChange={setCustomMessageOpen}
        student={student}
        teacherName={teacherName}
      />
    </>
  );
}

/**
 * Quick WhatsApp button for test results
 */
export function WhatsAppTestResultButton({
  student,
  testName,
  subjectName,
  marks,
  maxMarks,
  teacherName,
  classAverage,
  rank,
}: {
  student: User;
  testName: string;
  subjectName: string;
  marks: number;
  maxMarks: number;
  teacherName: string;
  classAverage?: number;
  rank?: number;
}) {
  if (!student.parentPhone || !isValidWhatsAppNumber(student.parentPhone)) {
    return null;
  }

  const percentage = (marks / maxMarks) * 100;

  const handleClick = () => {
    const data: TestResultData = {
      studentName: student.name,
      testName,
      subjectName,
      marks,
      maxMarks,
      percentage,
      classAverage,
      rank,
      teacherName,
    };
    openWhatsApp(student.parentPhone!, WhatsAppTemplates.testResults(data));
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleClick}
      className="bg-green-50 hover:bg-green-100 text-green-700 border-green-200"
    >
      <MessageCircle className="w-4 h-4 mr-1" />
      Send to Parent
    </Button>
  );
}

/**
 * Quick WhatsApp button for discipline updates
 */
export function WhatsAppDisciplineButton({
  student,
  change,
  reason,
  totalStars,
  teacherName,
}: {
  student: User;
  change: number;
  reason: string;
  totalStars: number;
  teacherName: string;
}) {
  if (!student.parentPhone || !isValidWhatsAppNumber(student.parentPhone)) {
    return null;
  }

  const handleClick = () => {
    const data: DisciplineUpdateData = {
      studentName: student.name,
      change,
      reason,
      totalStars,
      teacherName,
    };
    openWhatsApp(student.parentPhone!, WhatsAppTemplates.disciplineUpdate(data));
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleClick}
      className="bg-green-50 hover:bg-green-100 text-green-700 border-green-200"
    >
      <MessageCircle className="w-4 h-4 mr-1" />
      Notify Parent
    </Button>
  );
}

/**
 * Quick WhatsApp button for homework reminders
 */
export function WhatsAppHomeworkButton({
  student,
  homeworkTitle,
  description,
  dueDate,
  subjectName,
  teacherName,
}: {
  student: User;
  homeworkTitle: string;
  description: string;
  dueDate: string;
  subjectName: string;
  teacherName: string;
}) {
  if (!student.parentPhone || !isValidWhatsAppNumber(student.parentPhone)) {
    return null;
  }

  const handleClick = () => {
    const data: HomeworkReminderData = {
      studentName: student.name,
      homeworkTitle,
      description,
      dueDate,
      subjectName,
      teacherName,
    };
    openWhatsApp(student.parentPhone!, WhatsAppTemplates.homeworkReminder(data));
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleClick}
      className="bg-green-50 hover:bg-green-100 text-green-700 border-green-200"
    >
      <MessageCircle className="w-4 h-4 mr-1" />
      Remind Parent
    </Button>
  );
}

/**
 * Quick WhatsApp button for absent notification
 */
export function WhatsAppAbsentButton({
  student,
  date,
  className,
  subjectName,
  topicMissed,
  teacherName,
}: {
  student: User;
  date: string;
  className: string;
  subjectName: string;
  topicMissed?: string;
  teacherName: string;
}) {
  if (!student.parentPhone || !isValidWhatsAppNumber(student.parentPhone)) {
    return null;
  }

  const handleClick = () => {
    const data: AbsentNotificationData = {
      studentName: student.name,
      date,
      className,
      subjectName,
      topicMissed,
      teacherName,
    };
    openWhatsApp(student.parentPhone!, WhatsAppTemplates.absentNotification(data));
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleClick}
      className="bg-green-50 hover:bg-green-100 text-green-700 border-green-200"
    >
      <MessageCircle className="w-4 h-4 mr-1" />
      Notify Parent
    </Button>
  );
}
