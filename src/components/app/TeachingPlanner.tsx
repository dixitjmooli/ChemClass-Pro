'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useAuthStore } from '@/lib/store';
import {
  Subject,
  Chapter,
  TaughtProgress,
  SyllabusAssignment,
  TodoItem,
  getPredefinedSubjectsForClasses,
  subscribeToCustomSubjectsForInstitute,
  subscribeToAllTaughtProgressForTeacher,
  getUser,
  getSubjects,
  CustomSubject,
  createTodo,
  updateTodo,
  deleteTodo,
  toggleTodoComplete,
  subscribeToTodos
} from '@/lib/firebase-service';
import {
  BookOpen,
  ChevronRight,
  Clock,
  Plus,
  Trash2,
  Check,
  Circle,
  Calendar,
  Flag,
  Filter,
  ListTodo,
  AlertCircle,
  X,
  Edit2,
  Target,
  TrendingUp,
  Users,
  Loader2
} from 'lucide-react';

type FilterType = 'all' | 'pending' | 'completed' | 'overdue';
type CategoryType = 'teaching' | 'admin' | 'student' | 'personal';
type PriorityType = 'high' | 'medium' | 'low';

interface TeachingPlannerProps {
  instituteId?: string;
  assignments: { classId: string; subjectId: string }[];
  getClassName: (classId: string) => string;
  getSubjectName: (subjectId: string) => string;
}

interface NextTopicInfo {
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  chapterNo: number;
  chapterName: string;
  topicNo: number;
  topicName: string;
  topicId: string;
  progress: number;
  totalTopics: number;
  taughtTopics: number;
}

export function TeachingPlanner({
  instituteId,
  assignments,
  getClassName,
  getSubjectName
}: TeachingPlannerProps) {
  const { user } = useAuthStore();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [predefinedSubjects, setPredefinedSubjects] = useState<Subject[]>([]);
  const [customSubjects, setCustomSubjects] = useState<CustomSubject[]>([]);
  const [syllabusAssignments, setSyllabusAssignments] = useState<SyllabusAssignment[]>([]);
  const [taughtProgress, setTaughtProgress] = useState<TaughtProgress[]>([]);
  const [nextTopics, setNextTopics] = useState<NextTopicInfo[]>([]);

  // Todo state
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [filter, setFilter] = useState<FilterType>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<CategoryType>('teaching');
  const [priority, setPriority] = useState<PriorityType>('medium');
  const [dueDate, setDueDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState<{ open: boolean; todoId: string }>({
    open: false,
    todoId: ''
  });

  // Load data
  useEffect(() => {
    if (!user?.id) return;

    let unsubCustom: (() => void) | undefined;
    let unsubProgress: (() => void) | undefined;
    let unsubTodos: (() => void) | undefined;

    const loadData = async () => {
      try {
        // Load syllabus assignments
        const userData = await getUser(user.id);
        if (userData?.syllabusAssignments) {
          setSyllabusAssignments(userData.syllabusAssignments);
        }

        // Load predefined subjects for assigned classes
        const classNumbers = [...new Set(
          assignments.map(a => {
            const className = getClassName(a.classId);
            return parseInt(className.match(/\d+/)?.[0] || '0');
          }).filter(n => n > 0)
        )];

        if (classNumbers.length > 0) {
          const predefined = await getPredefinedSubjectsForClasses(classNumbers);
          setPredefinedSubjects(predefined);
        }

        // Subscribe to custom subjects
        if (instituteId) {
          unsubCustom = subscribeToCustomSubjectsForInstitute(instituteId, (subjects) => {
            setCustomSubjects(subjects);
          });
        } else if (user.role === 'independent_teacher') {
          const subjects = await getSubjects(null);
          setPredefinedSubjects(subjects);
        }

        // Subscribe to taught progress
        unsubProgress = subscribeToAllTaughtProgressForTeacher(user.id, (progress) => {
          setTaughtProgress(progress);
        });

        // Subscribe to todos
        unsubTodos = subscribeToTodos(user.id, (todoList) => {
          setTodos(todoList);
        });

      } catch (error) {
        console.error('Error loading teaching planner data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadData();

    return () => {
      if (unsubCustom) unsubCustom();
      if (unsubProgress) unsubProgress();
      if (unsubTodos) unsubTodos();
    };
  }, [user?.id, instituteId, assignments]);

  // Calculate next topics for each class
  useEffect(() => {
    if (!assignments.length || !taughtProgress.length && predefinedSubjects.length === 0 && customSubjects.length === 0) {
      setNextTopics([]);
      return;
    }

    const topics: NextTopicInfo[] = [];

    assignments.forEach(assignment => {
      const syllabusAssignment = syllabusAssignments.find(
        sa => sa.classId === assignment.classId && sa.subjectId === assignment.subjectId
      );

      if (!syllabusAssignment?.syllabusId) return;

      // Find the subject (predefined or custom)
      let subject: Subject | CustomSubject | undefined;

      if (syllabusAssignment.syllabusType === 'predefined') {
        subject = predefinedSubjects.find(s =>
          s.id === syllabusAssignment.syllabusId ||
          s.id === syllabusAssignment.syllabusId.replace(/_/g, ' ') ||
          s.id === syllabusAssignment.syllabusId.replace(/ /g, '_')
        );
      } else if (syllabusAssignment.syllabusType === 'custom') {
        subject = customSubjects.find(s => s.id === syllabusAssignment.syllabusId);
      }

      if (!subject?.chapters?.length) return;

      // Find progress for this subject
      const progress = taughtProgress.find(p =>
        p.subjectId === syllabusAssignment.syllabusId ||
        p.subjectId === assignment.subjectId
      );

      const totalTopics = subject.chapters.reduce((acc, ch) => acc + (ch.topics?.length || 0), 0);
      const taughtItems = progress?.items?.filter(i => i.taught) || [];
      const taughtTopicIds = new Set(taughtItems.map(i => i.topicId));

      // Find first untaught topic
      let foundNextTopic = false;
      for (const chapter of subject.chapters) {
        if (!chapter.topics?.length) continue;

        for (const topic of chapter.topics) {
          if (!taughtTopicIds.has(topic.id)) {
            topics.push({
              classId: assignment.classId,
              className: getClassName(assignment.classId),
              subjectId: assignment.subjectId,
              subjectName: getSubjectName(assignment.subjectId),
              chapterNo: chapter.chapterNo,
              chapterName: chapter.name,
              topicNo: topic.topicNo,
              topicName: topic.name,
              topicId: topic.id,
              progress: totalTopics > 0 ? Math.round((taughtItems.length / totalTopics) * 100) : 0,
              totalTopics,
              taughtTopics: taughtItems.length
            });
            foundNextTopic = true;
            break;
          }
        }
        if (foundNextTopic) break;
      }

      // If all topics are taught, show completion status
      if (!foundNextTopic && totalTopics > 0) {
        topics.push({
          classId: assignment.classId,
          className: getClassName(assignment.classId),
          subjectId: assignment.subjectId,
          subjectName: getSubjectName(assignment.subjectId),
          chapterNo: 0,
          chapterName: 'All topics completed!',
          topicNo: 0,
          topicName: 'Syllabus Complete',
          topicId: '',
          progress: 100,
          totalTopics,
          taughtTopics: totalTopics
        });
      }
    });

    // Sort by progress (lowest first - needs attention)
    topics.sort((a, b) => a.progress - b.progress);
    setNextTopics(topics);
  }, [assignments, syllabusAssignments, predefinedSubjects, customSubjects, taughtProgress, getClassName, getSubjectName]);

  // Todo handlers
  const handleAddTodo = async () => {
    if (!user?.id || !title.trim()) {
      toast({ title: 'Error', description: 'Title is required', variant: 'destructive' });
      return;
    }

    setIsSubmitting(true);
    try {
      await createTodo(user.id, {
        title: title.trim(),
        description: description.trim() || undefined,
        category,
        priority,
        dueDate: dueDate ? new Date(dueDate) : undefined
      });

      toast({ title: 'Success', description: 'Task added successfully' });
      resetForm();
      setShowAddForm(false);
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditTodo = async () => {
    if (!editingTodo || !title.trim()) {
      toast({ title: 'Error', description: 'Title is required', variant: 'destructive' });
      return;
    }

    setIsSubmitting(true);
    try {
      await updateTodo(editingTodo.id, {
        title: title.trim(),
        description: description.trim() || null,
        category,
        priority,
        dueDate: dueDate ? new Date(dueDate) : null
      });

      toast({ title: 'Success', description: 'Task updated successfully' });
      resetForm();
      setEditingTodo(null);
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleComplete = async (todoId: string, currentState: boolean) => {
    try {
      await toggleTodoComplete(todoId, !currentState);
      toast({
        title: currentState ? 'Task Reopened' : 'Task Completed',
        description: currentState ? 'Task marked as pending' : 'Great job! Task completed!'
      });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  };

  const handleDeleteTodo = async () => {
    try {
      await deleteTodo(deleteDialog.todoId);
      toast({ title: 'Deleted', description: 'Task removed' });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setDeleteDialog({ open: false, todoId: '' });
    }
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setCategory('teaching');
    setPriority('medium');
    setDueDate('');
  };

  const startEdit = (todo: TodoItem) => {
    setEditingTodo(todo);
    setTitle(todo.title);
    setDescription(todo.description || '');
    setCategory(todo.category);
    setPriority(todo.priority);
    setDueDate(todo.dueDate ? todo.dueDate.toISOString().split('T')[0] : '');
    setShowAddForm(false);
  };

  const getPriorityColor = (p: PriorityType): string => {
    switch (p) {
      case 'high': return 'text-red-600 bg-red-50 border-red-200';
      case 'medium': return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'low': return 'text-green-600 bg-green-50 border-green-200';
    }
  };

  const getCategoryIcon = (c: CategoryType): string => {
    switch (c) {
      case 'teaching': return '📚';
      case 'admin': return '📋';
      case 'student': return '👥';
      case 'personal': return '👤';
    }
  };

  const isOverdue = (todo: TodoItem): boolean => {
    return !todo.completed && !!todo.dueDate && new Date(todo.dueDate) < new Date();
  };

  const formatDate = (date: Date): string => {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    if (date.toDateString() === today.toDateString()) return 'Today';
    if (date.toDateString() === tomorrow.toDateString()) return 'Tomorrow';

    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const filteredTodos = todos.filter((todo) => {
    if (filter === 'all') return true;
    if (filter === 'pending') return !todo.completed;
    if (filter === 'completed') return todo.completed;
    if (filter === 'overdue') {
      return !todo.completed && todo.dueDate && new Date(todo.dueDate) < new Date();
    }
    return true;
  }).slice(0, 5);

  if (loading) {
    return (
      <Card>
        <CardContent className="py-8 text-center">
          <Loader2 className="w-8 h-8 mx-auto animate-spin text-purple-600 mb-4" />
          <p className="text-muted-foreground">Loading teaching planner...</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Next Topics to Teach */}
      <Card className="border-purple-200">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <Target className="w-5 h-5 text-purple-600" />
            Next Topics to Teach
            {nextTopics.filter(t => t.progress < 100).length > 0 && (
              <Badge variant="secondary" className="ml-2">
                {nextTopics.filter(t => t.progress < 100).length} pending
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {nextTopics.length === 0 ? (
            <div className="text-center py-6 text-muted-foreground">
              <BookOpen className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No syllabus assigned yet.</p>
              <p className="text-xs">Assign syllabus to your classes to see next topics.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {nextTopics.map((topic, index) => (
                <div
                  key={`${topic.classId}_${topic.subjectId}`}
                  className={`p-3 rounded-lg border transition-all ${
                    topic.progress === 100
                      ? 'bg-green-50 border-green-200'
                      : topic.progress < 50
                        ? 'bg-orange-50 border-orange-200'
                        : 'bg-white border-gray-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <Badge variant="outline" className="text-xs">
                          {topic.className}
                        </Badge>
                        <span className="text-xs text-muted-foreground">{topic.subjectName}</span>
                      </div>

                      {topic.progress === 100 ? (
                        <p className="font-medium text-green-700">
                          ✅ {topic.chapterName}
                        </p>
                      ) : (
                        <div>
                          <p className="text-sm text-muted-foreground">
                            Ch {topic.chapterNo}: {topic.chapterName}
                          </p>
                          <p className="font-medium">
                            Topic {topic.topicNo}: {topic.topicName}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="text-right">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-sm font-bold ${
                          topic.progress >= 80 ? 'text-green-600' :
                          topic.progress >= 50 ? 'text-yellow-600' :
                          'text-orange-600'
                        }`}>
                          {topic.progress}%
                        </span>
                      </div>
                      <div className="w-20 h-2 bg-gray-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            topic.progress >= 80 ? 'bg-green-500' :
                            topic.progress >= 50 ? 'bg-yellow-500' :
                            'bg-orange-500'
                          }`}
                          style={{ width: `${topic.progress}%` }}
                        />
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {topic.taughtTopics}/{topic.totalTopics} done
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Custom To-Do Tasks */}
      <Card className="border-purple-200">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg flex items-center gap-2">
              <ListTodo className="w-5 h-5 text-purple-600" />
              My Tasks
              {todos.filter(t => !t.completed).length > 0 && (
                <Badge variant="secondary" className="ml-2">
                  {todos.filter(t => !t.completed).length} pending
                </Badge>
              )}
            </CardTitle>
            {!showAddForm && !editingTodo && (
              <Button
                size="sm"
                onClick={() => setShowAddForm(true)}
                className="bg-purple-600 hover:bg-purple-700"
              >
                <Plus className="w-4 h-4 mr-1" />
                Add Task
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Add/Edit Form */}
          {(showAddForm || editingTodo) && (
            <Card className="bg-gray-50 border-dashed">
              <CardContent className="pt-4 space-y-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-medium text-sm">
                    {editingTodo ? 'Edit Task' : 'New Task'}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setShowAddForm(false);
                      setEditingTodo(null);
                      resetForm();
                    }}
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>

                <Input
                  placeholder="Task title..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />

                <Input
                  placeholder="Description (optional)..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-xs">Category</Label>
                    <Select value={category} onValueChange={(v) => setCategory(v as CategoryType)}>
                      <SelectTrigger className="h-8">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="teaching">📚 Teaching</SelectItem>
                        <SelectItem value="admin">📋 Admin</SelectItem>
                        <SelectItem value="student">👥 Student</SelectItem>
                        <SelectItem value="personal">👤 Personal</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs">Priority</Label>
                    <Select value={priority} onValueChange={(v) => setPriority(v as PriorityType)}>
                      <SelectTrigger className="h-8">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="high">🔴 High</SelectItem>
                        <SelectItem value="medium">🟡 Medium</SelectItem>
                        <SelectItem value="low">🟢 Low</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div>
                  <Label className="text-xs">Due Date (optional)</Label>
                  <Input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="h-8"
                  />
                </div>

                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setShowAddForm(false);
                      setEditingTodo(null);
                      resetForm();
                    }}
                    className="flex-1"
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    onClick={editingTodo ? handleEditTodo : handleAddTodo}
                    disabled={isSubmitting || !title.trim()}
                    className="flex-1 bg-purple-600 hover:bg-purple-700"
                  >
                    {isSubmitting ? 'Saving...' : (editingTodo ? 'Update' : 'Add')}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Filter Tabs */}
          <div className="flex gap-1 overflow-x-auto pb-1">
            {(['all', 'pending', 'completed', 'overdue'] as FilterType[]).map((f) => (
              <Button
                key={f}
                size="sm"
                variant={filter === f ? 'default' : 'ghost'}
                className={`text-xs ${filter === f ? 'bg-purple-600' : ''}`}
                onClick={() => setFilter(f)}
              >
                {f === 'all' && <Filter className="w-3 h-3 mr-1" />}
                {f === 'overdue' && <AlertCircle className="w-3 h-3 mr-1" />}
                {f.charAt(0).toUpperCase() + f.slice(1)}
                {f === 'pending' && todos.filter(t => !t.completed).length > 0 && (
                  <span className="ml-1 text-xs">({todos.filter(t => !t.completed).length})</span>
                )}
              </Button>
            ))}
          </div>

          {/* Todo List */}
          {filteredTodos.length === 0 ? (
            <div className="text-center py-6 text-muted-foreground">
              <ListTodo className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm">
                {filter === 'all' ? 'No tasks yet. Add your first task!' : `No ${filter} tasks`}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredTodos.map((todo) => (
                <div
                  key={todo.id}
                  className={`p-3 rounded-lg border transition-all ${
                    todo.completed
                      ? 'bg-gray-50 border-gray-200 opacity-60'
                      : isOverdue(todo)
                        ? 'bg-red-50 border-red-200'
                        : 'bg-white border-gray-200 hover:border-purple-300'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      onClick={() => handleToggleComplete(todo.id, todo.completed)}
                      className={`mt-0.5 flex-shrink-0 ${
                        todo.completed ? 'text-green-600' : 'text-gray-400 hover:text-purple-600'
                      }`}
                    >
                      {todo.completed ? (
                        <Check className="w-5 h-5" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>

                    <div className="flex-1 min-w-0">
                      <p className={`font-medium ${todo.completed ? 'line-through text-gray-500' : ''}`}>
                        {todo.title}
                      </p>

                      {todo.description && (
                        <p className="text-sm text-muted-foreground mt-0.5 line-clamp-2">
                          {todo.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        <Badge variant="outline" className="text-xs">
                          {getCategoryIcon(todo.category)} {todo.category}
                        </Badge>

                        <Badge variant="outline" className={`text-xs ${getPriorityColor(todo.priority)}`}>
                          <Flag className="w-3 h-3 mr-1" />
                          {todo.priority}
                        </Badge>

                        {todo.dueDate && (
                          <Badge
                            variant="outline"
                            className={`text-xs ${isOverdue(todo) ? 'text-red-600 bg-red-50' : ''}`}
                          >
                            <Calendar className="w-3 h-3 mr-1" />
                            {formatDate(todo.dueDate)}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 flex-shrink-0">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 p-0"
                        onClick={() => startEdit(todo)}
                      >
                        <Edit2 className="w-4 h-4 text-gray-500" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 p-0 text-red-500 hover:text-red-700"
                        onClick={() => setDeleteDialog({ open: true, todoId: todo.id })}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialog.open} onOpenChange={(open) => setDeleteDialog({ ...deleteDialog, open })}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Task</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this task? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteTodo} className="bg-red-600 hover:bg-red-700">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
