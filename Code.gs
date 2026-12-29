/**
 * AI Email Engine - Google Apps Script Implementation
 * Intelligent Email Automation Platform
 * 
 * Features:
 * - AI Email Generation using Groq API
 * - Google Sheets Integration for recipient management
 * - Gmail sending via GmailApp
 * - Email scheduling with triggers
 * - Bulk email campaigns
 * - Email management dashboard
 * - Personalization and tracking
 */

// ==========================================
// CONFIGURATION
// ==========================================

// Groq AI API Configuration
const GROQ_API_KEY = ScriptProperties.getProperty('GROQ_API_KEY');
const GROQ_MODEL = 'llama3-70b-8192';
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

// Google Sheets Configuration
const SHEET_ID = ScriptProperties.getProperty('EMAIL_SHEET_ID');
const RECIPIENTS_SHEET = 'Recipients';
const EMAIL_LOGS_SHEET = 'EmailLogs';
const DASHBOARD_SHEET = 'Dashboard';

// Email Status Constants
const EMAIL_STATUS = {
  PENDING: 'pending',
  SENT: 'sent',
  FAILED: 'failed',
  DRAFT: 'draft'
};

// Email Priority Levels
const EMAIL_PRIORITY = {
  LOW: 'low',
  NORMAL: 'normal',
  HIGH: 'high'
};

// ==========================================
// MAIN ENTRY POINTS
// ==========================================

/**
 * Initialize the AI Email Engine
 * Set up required properties and sheets
 */
function initializeEmailEngine() {
  try {
    // Initialize Script Properties
    if (!ScriptProperties.getProperty('GROQ_API_KEY')) {
      throw new Error('Groq API key not configured. Please set it in Project Settings.');
    }
    
    // Initialize Google Sheets structures
    setupEmailSheets();
    
    // Create default dashboard metrics
    createDefaultDashboard();
    
    // Setup email triggers
    setupEmailTriggers();
    
    Logger.log('AI Email Engine initialized successfully');
    return 'AI Email Engine initialized successfully';
  } catch (error) {
    Logger.log(' initialization error: ' + error.message);
    return 'Error: ' + error.message;
  }
}

/**
 * Setup Google Sheets structures for email management
 */
function setupEmailSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // Create Recipients sheet if it doesn't exist
  let recipientsSheet = ss.getSheetByName(RECIPIENTS_SHEET);
  if (!recipientsSheet) {
    recipientsSheet = ss.insertSheet(RECIPIENTS_SHEET);
    // Add headers
    recipientsSheet.appendRow([
      'Name', 'Email', 'Subject', 'Message', 'Status', 
      'Sent Date', 'Error Message', 'Priority', 'Created At'
    ]);
    recipientsSheet.setFrozenRows(1);
  }
  
  // Create EmailLogs sheet if it doesn't exist
  let emailLogsSheet = ss.getSheetByName(EMAIL_LOGS_SHEET);
  if (!emailLogsSheet) {
    emailLogsSheet = ss.insertSheet(EMAIL_LOGS_SHEET);
    // Add headers
    emailLogsSheet.appendRow([
      'Email ID', 'Recipient Email', 'Recipient Name', 'Subject', 
      'Body', 'Sent Date', 'Status', 'Error Message', 
      'Groq Response ID', 'Created At'
    ]);
    emailLogsSheet.setFrozenRows(1);
  }
  
  // Create Dashboard sheet if it doesn't exist
  let dashboardSheet = ss.getSheetByName(DASHBOARD_SHEET);
  if (!dashboardSheet) {
    dashboardSheet = ss.insertSheet(DASHBOARD_SHEET);
    createDefaultDashboard(dashboardSheet);
  }
  
  // Set Recipients sheet as default view
  ss.setActiveSheet(recipientsSheet);
  
  Logger.log('Google Sheets structures setup complete');
  return 'Sheets setup complete';
}

/**
 * Create default dashboard metrics
 */
function createDefaultDashboard(dashboardSheet) {
  if (!dashboardSheet) {
    dashboardSheet = SpreadsheetApp.getActiveSpreadsheet()
      .getSheetByName('Dashboard');
  }
  
  if (!dashboardSheet) return;
  
  dashboardSheet.clear();
  
  // Add headers
  dashboardSheet.appendRow([
    'Metric', 'Value', 'Last Updated'
  ]);
  
  // Add default metrics rows
  const now = new Date();
  dashboardSheet.appendRow(['Total Emails', '0', formatDate(now)]);
  dashboardSheet.appendRow(['Sent Emails', '0', formatDate(now)]);
  dashboardSheet.appendRow(['Pending Emails', '0', formatDate(now)]);
  dashboardSheet.appendRow(['Failed Emails', '0', formatDate(now)]);
  dashboardSheet.appendRow(['Last Send', 'Never', formatDate(now)]);
  
  // Freeze header row
  dashboardSheet.setFrozenRows(1);
  
  Logger.log('Default dashboard created');
}

/**
 * Setup email sending triggers
 */
function setupEmailTriggers() {
  // Delete existing triggers for this project
  const allTriggers = ScriptApp.getProjectTriggers();
  allTriggers.forEach(trigger => {
    ScriptApp.deleteTrigger(trigger);
  });
  
  // Create trigger for scheduled email sending
  // This runs every 5 minutes to check for pending emails
  try {
    ScriptApp.newTrigger('sendScheduledEmails')
      .everyMinutes(5)
      .create();
    Logger.log('Email sending trigger set up (every 5 minutes)');
  } catch (error) {
    Logger.log('Trigger setup error: ' + error.message);
  }
  
  return 'Triggers configured';
}

// ==========================================
// AI EMAIL GENERATION
// ==========================================

/**
 * Generate email using Groq AI
 * @param {Object} options - Email generation options
 * @param {string} options.topic - Email topic
 * @param {string} options.tone - Tone (formal, informal, friendly, business, academic)
 * @param {string} options.recipientName - Recipient name for personalization
 * @param {string} options.recipientInfo - Additional recipient info
 * @returns {Object} Generated email with subject and body
 */
function generateEmailWithAI(options) {
  try {
    const { topic, tone = 'professional', recipientName = '', recipientInfo = '' } = options;
    
    if (!topic || topic.trim().length === 0) {
      throw new Error('Email topic is required');
    }
    
    // Build the prompt for Groq AI
    const systemPrompt = "You are a professional email assistant. Draft concise, polite, and effective emails.";
    
    const personalizationInfo = recipientName || recipientInfo 
      ? `\nPersonalize this email for: ${recipientName || ''}. Additional info: ${recipientInfo || ''}`
      : '';
    
    const userPrompt = `Generate a ${tone} email about: ${topic}${personalizationInfo}\n\n` +
      `Requirements:\n` +
      `- Create a compelling subject line (max 60 characters)\n` +
      `- Write a professional email body\n` +
      `- Include appropriate greeting and closing\n` +
      `- Keep it concise (150-250 words maximum)\n` +
      `- Make it ${tone} in tone`;
    
    // Call Groq API
    const response = UrlFetchApp.fetch(GROQ_API_URL, {
      method: 'post',
      headers: {
        'Authorization': `Bearer ${GROQ_API_KEY}`,
        'Content-Type': 'application/json'
      },
      payload: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.7,
        max_tokens: 500
      })
    });
    
    const data = JSON.parse(getResponseContent(response));
    
    if (!response.getResponseCode() || data.error) {
      throw new Error(data.error?.message || 'Groq API error');
    }
    
    const aiResponse = data.choices[0].message.content;
    
    // Parse the AI response to extract subject and body
    const parsedEmail = parseAIEmailResponse(aiResponse);
    
    Logger.log('Email generated successfully with Groq AI');
    return {
      success: true,
      subject: parsedEmail.subject || `Email about ${topic}`,
      body: parsedEmail.body || aiResponse,
      rawResponse: aiResponse,
      generatedAt: new Date()
    };
    
  } catch (error) {
    Logger.log('AI email generation error: ' + error.message);
    return {
      success: false,
      error: error.message,
      subject: '',
      body: ''
    };
  }
}

/**
 * Parse AI response to extract subject and body
 */
function parseAIEmailResponse(aiResponse) {
  try {
    // Try to extract subject line
    const subjectMatch = aiResponse.match(/subject[:#]\s*(.+)/i);
    const subject = subjectMatch ? subjectMatch[1].trim() : '';
    
    // Try to extract email body (everything after subject or first paragraph)
    let bodyMatch = aiResponse.match(/body[:]\s*(.+)/i);
    let body = bodyMatch ? bodyMatch[1].trim() : '';
    
    // If no explicit body marker, find the main content
    if (!body) {
      // Split by common patterns and take the substantial content
      const lines = aiResponse.split('\n');
      const meaningfulLines = lines.filter(line => 
        line.length > 20 && 
        !line.toLowerCase().includes('subject') && 
        !line.toLowerCase().includes('email') &&
        !line.match(/^[\d+\.-]+$/)
      );
      body = meaningfulLines.slice(0, 5).join('\n').trim();
    }
    
    // Clean up the body - remove any remaining subject markers
    body = body.replace(/^subject:.*$/mi, '').trim();
    
    return { subject, body };
  } catch (error) {
    Logger.log('Parse AI response error: ' + error.message);
    return { subject: '', body: aiResponse };
  }
}

/**
 * Generate multiple personalized emails for a list of recipients
 */
function generateBulkEmails(topic, tone, recipientData) {
  try {
    if (!Array.isArray(recipientData) || recipientData.length === 0) {
      throw new Error('Recipient data array is required');
    }
    
    const generatedEmails = [];
    
    for (let i = 0; i < recipientData.length; i++) {
      const recipient = recipientData[i];
      const result = generateEmailWithAI({
        topic: topic,
        tone: tone,
        recipientName: recipient.name || '',
        recipientInfo: recipient.extraInfo || ''
      });
      
      generatedEmails.push({
        index: i,
        name: recipient.name || `Recipient ${i + 1}`,
        email: recipient.email || '',
        subject: result.subject,
        body: result.body,
        generatedAt: new Date()
      });
    }
    
    Logger.log(`Generated ${generatedEmails.length} bulk emails`);
    return {
      success: true,
      emails: generatedEmails
    };
    
  } catch (error) {
    Logger.log('Bulk email generation error: ' + error.message);
    return {
      success: false,
      error: error.message,
      emails: []
    };
  }
}

// ==========================================
// GOOGLE SHEETS INTEGRATION
// ==========================================

/**
 * Add a recipient to the spreadsheet
 */
function addRecipient(name, email, subject = '', message = '') {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('Recipients');
  
  if (!sheet) {
    throw new Error('Recipients sheet not found. Run initializeEmailEngine first.');
  }
  
  const now = new Date();
  const status = EMAIL_STATUS.PENDING;
  const priority = EMAIL_PRIORITY.NORMAL;
  
  sheet.appendRow([
    name || 'Unknown',
    email || 'unknown@example.com',
    subject || '',
    message || '',
    status,
    '',
    '',
    priority,
    now
  ]);
  
  Logger.log(`Added recipient: ${email}`);
  return { success: true, row: sheet.getLastRow() };
}

/**
 * Add multiple recipients from array
 */
function addRecipientsBatch(recipientArray) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('Recipients');
  
  if (!sheet) {
    throw new Error('Recipients sheet not found');
  }
  
  recipientArray.forEach(recipient => {
    const name = recipient.name || 'Unknown';
    const email = recipient.email || 'unknown@example.com';
    const subj = recipient.subject || '';
    const msg = recipient.message || '';
    
    const now = new Date();
    sheet.appendRow([name, email, subj, msg, EMAIL_STATUS.PENDING, '', '', EMAIL_PRIORITY.NORMAL, now]);
  });
  
  Logger.log(`Added ${recipientArray.length} recipients in batch`);
  return { success: true, count: recipientArray.length };
}

/**
 * Update email status in spreadsheet
 */
function updateEmailStatus(emailId, status, errorMessage = '') {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('Recipients');
  
  if (!sheet) {
    // Try email logs
    const logSheet = ss.getSheetByName('EmailLogs');
    if (logSheet) {
      const rows = logSheet.getLastRow();
      if (rows > 0) {
        logSheet.getRange(rows, 7).setValue(status); // Status column
        if (errorMessage) {
          logSheet.getRange(rows, 8).setValue(errorMessage); // Error message
        }
      }
    }
    return;
  }
  
  // Find the email by email address (column B)
  const data = sheet.getDataRange().getValues();
  for (let i = 0; i < data.length; i++) {
    if (data[i][1] === emailId || data[i][0] === emailId) {
      // Update status (column E) and error message (column G)
      sheet.getRange(i + 1, 5).setValue(status); // Status
      if (errorMessage) {
        sheet.getRange(i + 1, 7).setValue(errorMessage); // Error message
      }
      sheet.getRange(i + 1, 6).setValue(new Date()); // Sent date
      return { success: true, row: i + 1 };
    }
  }
  
  Logger.log(`Email ID ${emailId} not found in recipients`);
  return { success: false, error: 'Email not found' };
}

/**
 * Log email to spreadsheet
 */
function logEmailActivity(emailData) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const logSheet = ss.getSheetByName('EmailLogs');
  
  if (!logSheet) {
    throw new Error('EmailLogs sheet not found');
  }
  
  const row = [
    emailData.emailId || '',
    emailData.recipientEmail || '',
    emailData.recipientName || '',
    emailData.subject || '',
    emailData.body || '',
    emailData.sentDate || new Date(),
    emailData.status || EMAIL_STATUS.PENDING,
    emailData.errorMessage || '',
    emailData.groqResponseId || '',
    emailData.timestamp || new Date()
  ];
  
  logSheet.appendRow(row);
  Logger.log('Email activity logged');
  return { success: true, row: logSheet.getLastRow() };
}

// ==========================================
// GMAIL INTEGRATION
// ==========================================

/**
 * Send a single email via Gmail
 */
function sendEmailGmail(recipientEmail, recipientName, subject, body, sendFrom = 'me') {
  try {
    // Validate email address
    if (!recipientEmail || !recipientEmail.includes('@')) {
      throw new Error('Invalid email address');
    }
    
    // Validate subject
    if (!subject || subject.trim().length === 0) {
      throw new Error('Subject is required');
    }
    
    // Validate body
    if (!body || body.trim().length === 0) {
      throw new Error('Email body is required');
    }
    
    // Truncate subject if too long
    const truncatedSubject = subject.substring(0, 60);
    
    // Personalize the body if recipient name provided
    let personalizedBody = body;
    if (recipientName) {
      personalizedBody = body
        .replace(/{{name}}/gi, recipientName)
        .replace(/{{Name}}/gi, recipientName)
        .replace(/{{NAME}}/gi, recipientName);
    }
    
    // Send email
    const thread = GmailApp.sendEmail(
      recipientEmail,
      truncatedSubject,
      '', // Plain text version (empty since we use HTML)
      {
        name: 'Hunna AI Email Engine',
        htmlBody: personalizedBody,
        replyTo: ScriptApp.getUserEmail()
      }
    );
    
    const sentDate = new Date();
    
    // Log success
    logEmailActivity({
      emailId: thread.getId(),
      recipientEmail: recipientEmail,
      recipientName: recipientName || '',
      subject: truncatedSubject,
      body: body,
      sentDate: sentDate,
      status: EMAIL_STATUS.SENT,
      groqResponseId: thread.getId()
    });
    
    // Update recipient status
    updateEmailStatus(recipientEmail, EMAIL_STATUS.SENT);
    
    Logger.log(`Email sent successfully to ${recipientEmail}`);
    return {
      success: true,
      messageId: thread.getId(),
      threadId: thread.getId(),
      response: 'Email sent to ' + recipientEmail
    };
    
  } catch (error) {
    Logger.log('Gmail send error: ' + error.message);
    
    // Log failure
    try {
      logEmailActivity({
        emailId: '',
        recipientEmail: recipientEmail,
        recipientName: recipientName || '',
        subject: subject || '',
        body: body || '',
        sentDate: new Date(),
        status: EMAIL_STATUS.FAILED,
        errorMessage: error.message,
        groqResponseId: ''
      });
    } catch (logError) {
      // If logging fails, just continue
    }
    
    // Update recipient status to failed
    try {
      updateEmailStatus(recipientEmail, EMAIL_STATUS.FAILED, error.message);
    } catch (updateError) {
      // Ignore update errors
    }
    
    return {
      success: false,
      error: error.message,
      messageId: ''
    };
  }
}

/**
 * Send bulk emails with approval
 */
function sendBulkEmails(approvalRequired = true) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('Recipients');
  const logSheet = ss.getSheetByName('EmailLogs');
  
  if (!sheet) {
    throw new Error('Recipients sheet not found');
  }
  
  const data = sheet.getDataRange().getValues();
  const pendingEmails = [];
  
  // Collect pending emails
  for (let i = 1; i < data.length; i++) { // Skip header row
    const row = data[i];
    const status = row[4] || EMAIL_STATUS.PENDING; // Status column
    
    if (status === EMAIL_STATUS.PENDING) {
      pendingEmails.push({
        row: i + 1,
        name: row[0] || 'Unknown',
        email: row[1] || 'unknown@example.com',
        subject: row[2] || '',
        body: row[3] || '',
        createdAt: row[8] || new Date()
      });
    }
  }
  
  if (pendingEmails.length === 0) {
    return { success: true, sent: 0, message: 'No pending emails to send' };
  }
  
  // If approval required, check count
  if (approvalRequired) {
    const totalRecipients = pendingEmails.length;
    Logger.log(`Bulk send approval requested for ${totalRecipients} emails`);
    
    // Return approval request info
    return {
      success: true,
      requiresApproval: true,
      totalEmails: totalRecipients,
      pendingEmails: pendingEmails,
      message: `Please review and approve sending ${totalRecipients} emails`
    };
  }
  
  // Send emails
  let sentCount = 0;
  let failedCount = 0;
  
  for (const emailData of pendingEmails) {
    try {
      const result = sendEmailGmail(
        emailData.email,
        emailData.name,
        emailData.subject,
        emailData.body
      );
      
      if (result.success) {
        sentCount++;
        // Mark as sent in sheet (already done in sendEmailGmail)
      } else {
        failedCount++;
      }
    } catch (error) {
      failedCount++;
      Logger.log(`Failed to send email ${emailData.email}: ${error.message}`);
    }
    
    // Small delay to avoid Gmail rate limits
    Utilities.sleep(500);
  }
  
  // Update dashboard metrics
  updateDashboardMetrics();
  
  return {
    success: true,
    sent: sentCount,
    failed: failedCount,
    total: pendingEmails.length,
    message: `Sent ${sentCount} emails, ${failedCount} failed`
  };
}

/**
 * Send scheduled emails (triggered periodically)
 */
function sendScheduledEmails() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName('Recipients');
    
    if (!sheet) {
      return;
    }
    
    const data = sheet.getDataRange().getValues();
    let sentCount = 0;
    let failedCount = 0;
    
    for (let i = 1; i < data.length; i++) { // Skip header row
      const row = data[i];
      const status = row[4] || EMAIL_STATUS.PENDING;
      const sendDate = row[6]; // Sent date column
      
      // Check if email should be sent (status is pending and send date has passed)
      if (status === EMAIL_STATUS.PENDING && sendDate) {
        const now = new Date();
        
        // If sendDate is in the past or today, send it
        if (sendDate <= now) {
          const name = row[0] || 'Unknown';
          const email = row[1] || 'unknown@example.com';
          const subject = row[2] || '';
          const body = row[3] || '';
          
          try {
            const result = sendEmailGmail(email, name, subject, body);
            if (result.success) {
              sentCount++;
              // Mark this row as sent by updating status
              sheet.getRange(i + 1, 5).setValue(EMAIL_STATUS.SENT);
              sheet.getRange(i + 1, 6).setValue(now);
            } else {
              failedCount++;
              sheet.getRange(i + 1, 5).setValue(EMAIL_STATUS.FAILED);
              sheet.getRange(i + 1, 7).setValue(result.error || 'Unknown error');
              sheet.getRange(i + 1, 6).setValue(now);
            }
          } catch (error) {
            failedCount++;
            sheet.getRange(i + 1, 5).setValue(EMAIL_STATUS.FAILED);
            sheet.getRange(i + 1, 7).setValue(error.message);
            sheet.getRange(i + 1, 6).setValue(now);
          }
        }
      }
    }
    
    // Update dashboard
    updateDashboardMetrics();
    
    Logger.log(`Scheduled send: ${sentCount} sent, ${failedCount} failed`);
    
  } catch (error) {
    Logger.log('Scheduled emails error: ' + error.message);
  }
}

// ==========================================
// EMAIL MANAGEMENT
// ==========================================

/**
 * Get dashboard metrics
 */
function getDashboardMetrics() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // Try dashboard sheet first
  let dashboardSheet = ss.getSheetByName('Dashboard');
  if (!dashboardSheet) {
    // Update and create it
    dashboardSheet = ss.insertSheet('Dashboard');
    createDefaultDashboard(dashboardSheet);
  }
  
  // Try recipients sheet
  const recipientsSheet = ss.getSheetByName('Recipients');
  const emailLogsSheet = ss.getSheetByName('EmailLogs');
  
  let totalEmails = 0;
  let sentEmails = 0;
  let pendingEmails = 0;
  let failedEmails = 0;
  
  // Count from recipients sheet
  if (recipientsSheet) {
    const recipientsData = recipientsSheet.getDataRange().getValues();
    if (recipientsData.length > 1) {
      totalEmails = recipientsData.length - 1; // Subtract header
      
      for (let i = 1; i < recipientsData.length; i++) {
        const status = recipientsData[i][4] || EMAIL_STATUS.PENDING;
        if (status === EMAIL_STATUS.SENT) {
          sentEmails++;
        } else if (status === EMAIL_STATUS.PENDING) {
          pendingEmails++;
        } else if (status === EMAIL_STATUS.FAILED) {
          failedEmails++;
        }
      }
    }
  }
  
  // Count from email logs
  if (emailLogsSheet) {
    const logsData = emailLogsSheet.getDataRange().getValues();
    if (logsData.length > 1) {
      for (let i = 1; i < logsData.length; i++) {
        const status = logsData[i][6] || EMAIL_STATUS.PENDING;
        if (status === EMAIL_STATUS.SENT) {
          sentEmails++;
        } else if (status === EMAIL_STATUS.FAILED) {
          failedEmails++;
        }
      }
    }
  }
  
  // Update dashboard
  if (dashboardSheet) {
    dashboardSheet.clear();
    dashboardSheet.appendRow(['Metric', 'Value', 'Last Updated']);
    dashboardSheet.appendRow(['Total Emails', totalEmails, new Date()]);
    dashboardSheet.appendRow(['Sent Emails', sentEmails, new Date()]);
    dashboardSheet.appendRow(['Pending Emails', pendingEmails, new Date()]);
    dashboardSheet.appendRow(['Failed Emails', failedEmails, new Date()]);
    
    // Find last send date
    let lastSend = 'Never';
    if (emailLogsSheet) {
      const logsData = emailLogsSheet.getDataRange().getValues();
      if (logsData.length > 1) {
        for (let i = logsData.length - 1; i >= 1; i--) {
          if (logsData[i][5] && logsData[i][5] instanceof Date) {
            lastSend = formatDateTime(logsData[i][5]);
            break;
          }
        }
      }
    }
    dashboardSheet.appendRow(['Last Send', lastSend, new Date()]);
    dashboardSheet.setFrozenRows(1);
  }
  
  return {
    total: totalEmails,
    sent: sentEmails,
    pending: pendingEmails,
    failed: failedEmails
  };
}

/**
 * Format date for display
 */
function formatDate(date) {
  if (!(date instanceof Date)) return date;
  return Utilities.formatDate(date, Session.getScriptTimeZone(), 'MMM dd, yyyy');
}

/**
 * Format date time for display
 */
function formatDateTime(date) {
  if (!(date instanceof Date)) return date;
  return Utilities.formatDate(date, Session.getScriptTimeZone(), 'MMM dd, yyyy HH:mm:ss');
}

/**
 * Update dashboard metrics in spreadsheet
 */
function updateDashboardMetrics() {
  const metrics = getDashboardMetrics();
  Logger.log('Dashboard metrics updated:', metrics);
  return metrics;
}

/**
 * Get email activity logs
 */
function getEmailLogs(maxRows = 50) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const logSheet = ss.getSheetByName('EmailLogs');
  
  if (!logSheet) {
    return { success: false, error: 'EmailLogs sheet not found' };
  }
  
  const data = logSheet.getDataRange().getValues();
  const rows = data.length;
  
  // Return last maxRows rows (excluding header)
  const startRow = Math.max(1, rows - maxRows);
  
  const logs = [];
  for (let i = startRow; i < rows; i++) {
    const row = data[i];
    logs.push({
      id: row[0] || '',
      recipientEmail: row[1] || '',
      recipientName: row[2] || '',
      subject: row[3] || '',
      bodyPreview: row[4] ? row[4].substring(0, 50) + '...' : '',
      sentDate: row[5] ? row[5].toString() : '',
      status: row[6] || '',
      errorMessage: row[7] || '',
      groqResponseId: row[8] || '',
      createdAt: row[9] || ''
    });
  }
  
  return {
    success: true,
    logs: logs,
    total: rows - 1 // Exclude header
  };
}

/**
 * Retry failed emails
 */
function retryFailedEmails() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('Recipients');
  
  if (!sheet) {
    return { success: false, error: 'Recipients sheet not found' };
  }
  
  const data = sheet.getDataRange().getValues();
  let retryCount = 0;
  
  for (let i = 1; i < data.length; i++) {
    const status = data[i][4] || EMAIL_STATUS.PENDING;
    
    if (status === EMAIL_STATUS.FAILED) {
      const email = data[i][1] || '';
      const name = data[i][0] || 'Unknown';
      const subject = data[i][2] || '';
      const body = data[i][3] || '';
      
      // Reset status to pending
      sheet.getRange(i + 1, 5).setValue(EMAIL_STATUS.PENDING);
      sheet.getRange(i + 1, 7).setValue(''); // Clear error message
      
      // Try to send
      try {
        const result = sendEmailGmail(email, name, subject, body);
        retryCount++;
        Logger.log(`Retry ${retryCount}: ${result.success ? 'Success' : 'Failed'} for ${email}`);
      } catch (error) {
        Logger.log(`Retry failed for ${email}: ${error.message}`);
      }
    }
  }
  
  // Update dashboard
  updateDashboardMetrics();
  
  return {
    success: true,
    retried: retryCount,
    message: `Retried ${retryCount} failed emails`
  };
}

// ==========================================
// USER INTERFACE (HTML SERVICE)
// ==========================================

/**
 * Create the main email engine dashboard HTML
 */
function getEmailEngineDashboard() {
  const html = HtmlService.createHtmlFromFile('EmailEngineDashboard')
    .setTitle('Hunna AI Email Engine')
    .setWidth(1200)
    .setHeight(800);
  
  return html;
}

/**
 * Include CSS file
 */
function includeCss(fileName) {
  const ss = HtmlService.createHtmlOutputFromFile('CssInclude');
  ss.setSsid(fileName);
  return ss.getContent();
}

/**
 * Include JavaScript file
 */
function includeJs(fileName) {
  const ss = HtmlService.createHtmlOutputFromFile('JsInclude');
  ss.setSsid(fileName);
  return ss.getContent();
}

/**
 * Show email generation workspace
 */
function showEmailGenerationWorkspace() {
  const html = HtmlService.createHtmlFromFile('EmailGenerationWorkspace')
    .setTitle('Email Generation')
    .setWidth(1000)
    .setHeight(700);
  
  return html;
}

/**
 * Show recipient management
 */
function showRecipientManagement() {
  const html = HtmlService.createHtmlFromFile('RecipientManagement')
    .setTitle('Recipient Management')
    .setWidth(1000)
    .setHeight(700);
  
  return html;
}

/**
 * Show scheduling interface
 */
function showSchedulingInterface() {
  const html = HtmlService.createHtmlFromFile('SchedulingInterface')
    .setTitle('Email Scheduling')
    .setWidth(1000)
    .setHeight(700);
  
  return html;
}

/**
 * Show analytics dashboard
 */
function showAnalyticsDashboard() {
  const html = HtmlService.createHtmlFromFile('AnalyticsDashboard')
    .setTitle('Email Analytics')
    .setWidth(1200)
    .setHeight(800);
  
  return html;
}

// ==========================================
// UTILITY FUNCTIONS
// ==========================================

/**
 * Validate Groq API key
 */
function validateApiKey() {
  const key = ScriptProperties.getProperty('GROQ_API_KEY');
  if (!key) {
    return { valid: false, message: 'Groq API key not configured' };
  }
  if (key.length < 20) {
    return { valid: false, message: 'API key appears to be invalid (too short)' };
  }
  return { valid: true, message: 'API key validated successfully' };
}

/**
 * Test Groq AI connection
 */
function testGroqConnection() {
  try {
    const response = UrlFetchApp.fetch(GROQ_API_URL, {
      method: 'post',
      headers: {
        'Authorization': `Bearer ${GROQ_API_KEY}`,
        'Content-Type': 'application/json'
      },
      payload: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          { role: 'system', content: 'You are a test.' },
          { role: 'user', content: 'Test message.' }
        ],
        temperature: 0.5,
        max_tokens: 10
      })
    });
    
    const data = JSON.parse(getResponseContent(response));
    
    if (data.choices && data.choices[0].message) {
      return {
        success: true,
        response: data.choices[0].message.content,
        message: 'Groq API connection successful'
      };
    } else {
      return {
        success: false,
        message: 'Unexpected API response format'
      };
    }
  } catch (error) {
    return {
      success: false,
      message: 'Groq API connection failed: ' + error.message
    };
  }
}

/**
 * Get available Groq models (limited info)
 */
function getGroqModels() {
  return {
    defaultModel: GROQ_MODEL,
    availableModels: ['llama3-70b-8192', 'mixtral-8x7b-32768', 'gemma-7b-it'],
    description: 'Groq AI models for email generation and other AI tasks'
  };
}

/**
 * Clear all data (admin function)
 * @param {boolean} confirm - Must be true to confirm clearance
 */
function clearAllData(confirm = false) {
  if (!confirm) {
    throw new Error('Operation cancelled. Set confirm=true to proceed.');
  }
  
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheets = ss.getSheets();
  
  // Keep only the first sheet, clear others
  sheets.forEach(sheet => {
    if (sheet.getName() !== ss.getName()) {
      ss.deleteSheet(sheet);
    }
  });
  
  // Re-create default structures
  setupEmailSheets();
  createDefaultDashboard();
  
  Logger.log('All data cleared and structures reinitialized');
  return { success: true, message: 'All data cleared successfully' };
}

/**
 * Export email data as CSV
 */
function exportEmailData() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('Recipients');
  
  if (!sheet) {
    return { success: false, error: 'Recipients sheet not found' };
  }
  
  const data = sheet.getDataRange().getValues();
  let csv = '';
  
  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    const rowCSV = row.map(cell => {
      // Escape quotes and wrap in quotes if contains comma
      const str = cell === null || cell === undefined ? '' : String(cell);
      if str.includes(',') || str.includes('"') || str.includes('\n') {
        return '"' + str.replace(/"/g, '""') + '"';
      }
      return str;
    });
    csv += rowCSV.join(',') + '\n';
  }
  
  // Create a file to download
  const blob = Utilities.newBlob(csv, 'text/csv', 'email_data_' + new Date().toISOString().slice(0, 10) + '.csv');
  blob.setMimeType(MimeType.CSV);
  
  return {
    success: true,
    csvData: csv,
    message: 'Email data exported as CSV'
  };
}

/**
 * Main function to test the entire system
 */
function testEmailEngine() {
  console.log('=== AI Email Engine Test ===\n');
  
  // Step 1: Initialize
  console.log('1. Initializing Email Engine...');
  const initResult = initializeEmailEngine();
  console.log('   Result:', initResult);
  
  // Step 2: Validate API key
  console.log('\n2. Validating Groq API Key...');
  const apiKeyResult = validateApiKey();
  console.log('   Result:', apiKeyResult);
  
  // Step 3: Test Groq connection
  console.log('\n3. Testing Groq AI Connection...');
  const groqTest = testGroqConnection();
  console.log('   Result:', groqTest.success ? 'Success' : 'Failed - ' + groqTest.message);
  
  // Step 4: Generate sample email
  console.log('\n4. Generating sample email...');
  const generateResult = generateEmailWithAI({
    topic: 'Quarterly performance review and Q4 goals',
    tone: 'professional',
    recipientName: 'John Doe',
    recipientInfo: 'Works in engineering department'
  });
  console.log('   Result:', generateResult.success ? 'Success' : 'Failed');
  if (generateResult.success) {
    console.log('   Subject:', generateResult.subject);
    console.log('   Body Preview:', generateResult.body.substring(0, 100) + '...');
  }
  
  // Step 5: Add test recipient
  console.log('\n5. Adding test recipient...');
  const addResult = addRecipient(
    'John Doe',
    'john.doe@example.com',
    'Test Email Subject',
    'This is a test email body'
  );
  console.log('   Result:', addResult.success ? 'Success (Row ' + addResult.row + ')' : 'Failed');
  
  // Step 6: Get dashboard metrics
  console.log('\n6. Getting dashboard metrics...');
  const metrics = getDashboardMetrics();
  console.log('   Result:', JSON.stringify(metrics));
  
  console.log('\n=== Test Complete ===');
  return {
    initialization: initResult,
    apiKey: apiKeyResult,
    groqConnection: groqTest,
    emailGeneration: generateResult,
    recipientAdded: addResult,
    dashboardMetrics: metrics
  };
}