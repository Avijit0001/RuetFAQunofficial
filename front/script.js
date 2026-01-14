// ========================================
// Configuration
// ========================================
const API_BASE_URL = 'http://localhost:8000';
const MAX_MESSAGE_LENGTH = 500;

// ========================================
// State Management
// ========================================
let conversationHistory = [];
let isWaitingForResponse = false;

// ========================================
// DOM Elements
// ========================================
const chatMessages = document.getElementById('chatMessages');
const chatForm = document.getElementById('chatForm');
const messageInput = document.getElementById('messageInput');
const sendBtn = document.getElementById('sendBtn');
const charCounter = document.getElementById('charCounter');
const typingIndicator = document.getElementById('typingIndicator');
const clearChatBtn = document.getElementById('clearChatBtn');
const downloadChatBtn = document.getElementById('downloadChatBtn');
const quickQuestionBtns = document.querySelectorAll('.quick-question-btn');

// ========================================
// Utility Functions
// ========================================

/**
 * Format timestamp to readable time
 */
function formatTime(date = new Date()) {
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    return `${hours}:${minutes}`;
}

/**
 * Scroll chat to bottom
 */
function scrollToBottom() {
    chatMessages.scrollTo({
        top: chatMessages.scrollHeight,
        behavior: 'smooth'
    });
}

/**
 * Show typing indicator
 */
function showTypingIndicator() {
    typingIndicator.classList.add('active');
}

/**
 * Hide typing indicator
 */
function hideTypingIndicator() {
    typingIndicator.classList.remove('active');
}

/**
 * Sanitize HTML to prevent XSS
 */
function sanitizeHTML(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * Format message text with basic markdown support
 */
function formatMessageText(text) {
    // Convert URLs to links
    text = text.replace(
        /(https?:\/\/[^\s]+)/g,
        '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'
    );
    
    // Convert **bold** to <strong>
    text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    
    // Convert *italic* to <em>
    text = text.replace(/\*(.+?)\*/g, '<em>$1</em>');
    
    // Convert line breaks
    text = text.replace(/\n/g, '<br>');
    
    return text;
}

/**
 * Create message element
 */
function createMessageElement(message, isUser = false, sources = []) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isUser ? 'user-message' : 'bot-message'}`;
    
    const avatarDiv = document.createElement('div');
    avatarDiv.className = 'message-avatar';
    avatarDiv.innerHTML = isUser ? '<i class="fas fa-user"></i>' : '<i class="fas fa-robot"></i>';
    
    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';
    
    const bubbleDiv = document.createElement('div');
    bubbleDiv.className = 'message-bubble';
    
    // Format message with basic markdown
    const formattedMessage = formatMessageText(sanitizeHTML(message));
    bubbleDiv.innerHTML = `<p>${formattedMessage}</p>`;
    
    const timeDiv = document.createElement('div');
    timeDiv.className = 'message-time';
    timeDiv.textContent = formatTime();
    
    contentDiv.appendChild(bubbleDiv);
    
    // Add sources if available
    if (!isUser && sources && sources.length > 0) {
        const sourcesDiv = document.createElement('div');
        sourcesDiv.className = 'message-sources';
        
        sources.forEach(source => {
            const sourceLink = document.createElement('a');
            sourceLink.href = source;
            sourceLink.target = '_blank';
            sourceLink.rel = 'noopener noreferrer';
            sourceLink.className = 'source-link';
            sourceLink.innerHTML = `<i class="fas fa-external-link-alt"></i> ${new URL(source).hostname}`;
            sourcesDiv.appendChild(sourceLink);
        });
        
        contentDiv.appendChild(sourcesDiv);
    }
    
    contentDiv.appendChild(timeDiv);
    
    messageDiv.appendChild(avatarDiv);
    messageDiv.appendChild(contentDiv);
    
    return messageDiv;
}

/**
 * Add message to chat
 */
function addMessage(message, isUser = false, sources = []) {
    const messageElement = createMessageElement(message, isUser, sources);
    chatMessages.appendChild(messageElement);
    scrollToBottom();
    
    // Add to conversation history
    conversationHistory.push({
        role: isUser ? 'user' : 'assistant',
        content: message,
        timestamp: new Date().toISOString()
    });
}

/**
 * Send message to API
 */
async function sendMessage(message) {
    if (!message.trim() || isWaitingForResponse) {
        return;
    }
    
    // Add user message to chat
    addMessage(message, true);
    
    // Clear input
    messageInput.value = '';
    updateCharCounter();
    
    // Show typing indicator
    showTypingIndicator();
    isWaitingForResponse = true;
    sendBtn.disabled = true;
    
    try {
        const response = await fetch(`${API_BASE_URL}/api/chat`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                message: message,
                conversation_history: conversationHistory.slice(-10) // Send last 10 messages
            })
        });
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        // Hide typing indicator
        hideTypingIndicator();
        
        // Add bot response to chat
        addMessage(data.response, false, data.sources || []);
        
    } catch (error) {
        console.error('Error sending message:', error);
        hideTypingIndicator();
        
        // Show error message
        addMessage(
            'I apologize, but I\'m having trouble connecting to the server. Please ensure the backend is running and try again. If the problem persists, please visit the official RUET website at https://www.ruet.ac.bd/',
            false
        );
    } finally {
        isWaitingForResponse = false;
        sendBtn.disabled = false;
        messageInput.focus();
    }
}

/**
 * Update character counter
 */
function updateCharCounter() {
    const length = messageInput.value.length;
    charCounter.textContent = `${length}/${MAX_MESSAGE_LENGTH}`;
    
    if (length > MAX_MESSAGE_LENGTH * 0.9) {
        charCounter.style.color = 'var(--warning)';
    } else {
        charCounter.style.color = 'var(--gray-500)';
    }
}

/**
 * Auto-resize textarea
 */
function autoResizeTextarea() {
    messageInput.style.height = 'auto';
    messageInput.style.height = Math.min(messageInput.scrollHeight, 120) + 'px';
}

/**
 * Clear chat
 */
function clearChat() {
    if (confirm('Are you sure you want to clear the conversation?')) {
        // Keep only the welcome message
        const welcomeMessage = chatMessages.querySelector('.message');
        chatMessages.innerHTML = '';
        if (welcomeMessage) {
            chatMessages.appendChild(welcomeMessage);
        }
        conversationHistory = [];
    }
}

/**
 * Download chat history
 */
function downloadChat() {
    if (conversationHistory.length === 0) {
        alert('No conversation to download.');
        return;
    }
    
    const chatText = conversationHistory.map(msg => {
        const role = msg.role === 'user' ? 'You' : 'RUET Assistant';
        const time = new Date(msg.timestamp).toLocaleString();
        return `[${time}] ${role}: ${msg.content}`;
    }).join('\n\n');
    
    const blob = new Blob([chatText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ruet-chat-${new Date().toISOString().split('T')[0]}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

/**
 * Handle quick question click
 */
function handleQuickQuestion(question) {
    messageInput.value = question;
    updateCharCounter();
    autoResizeTextarea();
    messageInput.focus();
    
    // Optionally, auto-send the question
    setTimeout(() => {
        sendMessage(question);
    }, 300);
}

// ========================================
// Event Listeners
// ========================================

// Form submit
chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const message = messageInput.value.trim();
    if (message) {
        sendMessage(message);
    }
});

// Input events
messageInput.addEventListener('input', () => {
    updateCharCounter();
    autoResizeTextarea();
});

// Enter key to send (Shift+Enter for new line)
messageInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        chatForm.dispatchEvent(new Event('submit'));
    }
});

// Clear chat button
clearChatBtn.addEventListener('click', clearChat);

// Download chat button
downloadChatBtn.addEventListener('click', downloadChat);

// Quick question buttons
quickQuestionBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        const question = btn.getAttribute('data-question');
        handleQuickQuestion(question);
    });
});

// ========================================
// API Health Check
// ========================================
async function checkAPIHealth() {
    try {
        const response = await fetch(`${API_BASE_URL}/api/health`);
        if (response.ok) {
            console.log('✅ Backend API is healthy');
            return true;
        }
    } catch (error) {
        console.warn('⚠️ Backend API is not responding. Please ensure the server is running.');
        console.warn('Run: cd back && pip install -r requirements.txt && python main.py');
        return false;
    }
}

// ========================================
// Initialization
// ========================================
document.addEventListener('DOMContentLoaded', () => {
    console.log('🚀 RUET Intelligent FAQ Assistant initialized');
    
    // Check API health
    checkAPIHealth();
    
    // Focus on input
    messageInput.focus();
    
    // Initial character counter update
    updateCharCounter();
    
    // Add welcome animation
    const messages = chatMessages.querySelectorAll('.message');
    messages.forEach((msg, index) => {
        msg.style.animationDelay = `${index * 0.1}s`;
    });
});

// ========================================
// Service Worker (Optional - for PWA)
// ========================================
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        // Uncomment to enable service worker
        // navigator.serviceWorker.register('/sw.js')
        //     .then(reg => console.log('Service Worker registered'))
        //     .catch(err => console.log('Service Worker registration failed'));
    });
}

// ========================================
// Error Handling
// ========================================
window.addEventListener('error', (e) => {
    console.error('Global error:', e.error);
});

window.addEventListener('unhandledrejection', (e) => {
    console.error('Unhandled promise rejection:', e.reason);
});

// ========================================
// Export for testing (if needed)
// ========================================
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        sendMessage,
        addMessage,
        formatMessageText,
        sanitizeHTML
    };
}
