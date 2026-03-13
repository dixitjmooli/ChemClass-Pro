// WhatsApp Click-to-Chat Utility for ChemClass Pro
// This utility generates WhatsApp click-to-chat URLs for parent communication

/**
 * Format phone number for WhatsApp (remove spaces, dashes, add country code if needed)
 * @param phone - Phone number string
 * @returns Formatted phone number for WhatsApp URL
 */
export function formatPhoneForWhatsApp(phone: string): string {
  if (!phone) return '';
  
  // Remove all non-numeric characters
  let cleaned = phone.replace(/\D/g, '');
  
  // Add India country code if not present
  if (cleaned.length === 10) {
    cleaned = '91' + cleaned;
  } else if (cleaned.length === 11 && cleaned.startsWith('0')) {
    // Remove leading 0 and add 91
    cleaned = '91' + cleaned.substring(1);
  }
  
  return cleaned;
}

/**
 * Generate WhatsApp click-to-chat URL
 * @param phone - Parent's phone number
 * @param message - Pre-filled message
 * @returns WhatsApp URL
 */
export function getWhatsAppURL(phone: string, message: string): string {
  const formattedPhone = formatPhoneForWhatsApp(phone);
  const encodedMessage = encodeURIComponent(message);
  return `https://wa.me/${formattedPhone}?text=${encodedMessage}`;
}

/**
 * Message templates for different scenarios
 */
export const WhatsAppTemplates = {
  // Progress Report - Monthly/Weekly summary
  progressReport: (data: {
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
  }): string => {
    const gap = data.taughtProgressPercentage - data.progressPercentage;
    const isAhead = gap <= 0;
    const gapText = isAhead ? `${Math.abs(gap)}% ahead` : `${gap}% behind`;
    
    // Assessment based on gap with teacher's progress
    let assessment = '';
    let personalMessage = '';
    
    if (isAhead) {
      assessment = '✅ *Great!* Your child is keeping pace with the class!';
      personalMessage = 'Your child is doing wonderfully! Continue encouraging them to maintain this excellent performance.';
    } else if (gap <= 10) {
      assessment = '⚠️ Your child is slightly behind. A little extra effort will help!';
      personalMessage = 'With some extra focus and regular revision, your child can easily catch up. Please ensure they complete their homework on time.';
    } else if (gap <= 25) {
      assessment = '⚠️ Your child needs to catch up. Please ensure regular studies.';
      personalMessage = 'Your child has good potential. With consistent effort and regular attendance, they can definitely improve and bridge this gap.';
    } else {
      assessment = '❌ Your child is significantly behind. Immediate attention needed.';
      personalMessage = 'Please schedule a meeting with the teacher to discuss how to help your child. Extra classes or personal attention may be required.';
    }
    
    return `📚 *ChemClass Pro - ${data.period} Progress Report*
${data.instituteName ? `🏫 *${data.instituteName}*\n` : ''}
Dear Parent,

Here's the progress update for *${data.studentName}*:

📖 *Subject:* ${data.subjectName}
🏫 *Class:* ${data.className}

📊 *Progress Summary:*
• Your Child's Progress: ${data.progressPercentage}%
• Teacher's Taught Progress: ${data.taughtProgressPercentage}%
• Gap: ${gapText}

📝 *Assessment:*
${assessment}

⭐ *Discipline Stars:* ${data.disciplineStars} ⭐

_${personalMessage}_

Best regards,
${data.teacherName}
${data.instituteName || 'ChemClass Pro'}
ChemClass Pro`;
  },

  // Test Results - Immediate notification
  testResults: (data: {
    studentName: string;
    testName: string;
    subjectName: string;
    marks: number;
    maxMarks: number;
    percentage: number;
    classAverage?: number;
    rank?: number;
    teacherName: string;
  }): string => {
    const status = data.percentage >= 80 ? '🏆 Outstanding!' :
                   data.percentage >= 60 ? '👏 Good Job!' :
                   data.percentage >= 40 ? '📚 Can do better!' : '⚠️ Needs improvement';
    
    return `📝 *Test Results - ChemClass Pro*

Dear Parent,

*${data.studentName}*'s test results are out!

📋 *Test:* ${data.testName}
📖 *Subject:* ${data.subjectName}

📊 *Score:* ${data.marks}/${data.maxMarks} (${data.percentage.toFixed(1)}%)
${data.classAverage ? `📈 *Class Average:* ${data.classAverage.toFixed(1)}%` : ''}
${data.rank ? `🏅 *Class Rank:* ${data.rank}` : ''}

${status}

${data.percentage < 40 ? 'Please ensure the student revises the chapter thoroughly.' : 
  data.percentage < 60 ? 'Extra practice recommended for better performance.' : 
  'Encourage the student to maintain this performance!'}

Best regards,
${data.teacherName}
ChemClass Pro`;
  },

  // Homework Reminder
  homeworkReminder: (data: {
    studentName: string;
    homeworkTitle: string;
    description: string;
    dueDate: string;
    subjectName: string;
    teacherName: string;
  }): string => {
    return `📝 *Homework Reminder - ChemClass Pro*

Dear Parent,

This is a reminder about pending homework for *${data.studentName}*:

📖 *Subject:* ${data.subjectName}
📋 *Homework:* ${data.homeworkTitle}

📝 *Details:*
${data.description}

📅 *Due Date:* ${data.dueDate}

Please ensure the homework is completed on time.

Best regards,
${data.teacherName}
ChemClass Pro`;
  },

  // Discipline Update - Star change notification
  disciplineUpdate: (data: {
    studentName: string;
    change: number;
    reason: string;
    totalStars: number;
    teacherName: string;
  }): string => {
    const emoji = data.change > 0 ? '⭐' : '⚠️';
    const action = data.change > 0 ? 'Awarded' : 'Deducted';
    
    return `${emoji} *Discipline Update - ChemClass Pro*

Dear Parent,

${data.change > 0 ? '🎉 Great news!' : '📝 Important update:'}

${action} *${Math.abs(data.change)} star(s)* ${data.change > 0 ? 'to' : 'from'} *${data.studentName}*

📝 *Reason:* ${data.reason}

⭐ *Total Stars:* ${data.totalStars}

${data.change > 0 ? 'Keep encouraging this positive behavior!' : 
  'Please discuss this with your child and help them improve.'}

Best regards,
${data.teacherName}
ChemClass Pro`;
  },

  // Absent Notification
  absentNotification: (data: {
    studentName: string;
    date: string;
    className: string;
    subjectName: string;
    topicMissed?: string;
    teacherName: string;
  }): string => {
    return `📋 *Absence Notification - ChemClass Pro*

Dear Parent,

*${data.studentName}* was marked absent today.

📅 *Date:* ${data.date}
🏫 *Class:* ${data.className}
📖 *Subject:* ${data.subjectName}
${data.topicMissed ? `📚 *Topic Missed:* ${data.topicMissed}` : ''}

${data.topicMissed ? 'Please ensure the student studies the missed topic from notes/NCERT.' : 
  'Please ensure the student catches up on missed lessons.'}

Regular attendance is important for academic success.

Best regards,
${data.teacherName}
ChemClass Pro`;
  },

  // Custom Message
  customMessage: (data: {
    studentName: string;
    message: string;
    teacherName: string;
  }): string => {
    return `📱 *Message from Teacher - ChemClass Pro*

Dear Parent,

Regarding *${data.studentName}*:

${data.message}

Best regards,
${data.teacherName}
ChemClass Pro`;
  }
};

/**
 * Open WhatsApp with pre-filled message
 * @param phone - Parent's phone number
 * @param message - Pre-filled message
 */
export function openWhatsApp(phone: string, message: string): void {
  const url = getWhatsAppURL(phone, message);
  window.open(url, '_blank');
}

/**
 * Check if phone number is valid for WhatsApp
 * @param phone - Phone number to validate
 * @returns boolean indicating validity
 */
export function isValidWhatsAppNumber(phone: string): boolean {
  if (!phone) return false;
  const cleaned = phone.replace(/\D/g, '');
  return cleaned.length >= 10;
}
