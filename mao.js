/* ========================================================= */
/* 1. SHARED GLOBAL FUNCTIONS (Logout, Username & Supabase) */
/* ========================================================= */
const SUPABASE_URL = 'https://royhfoitjlwucfaffsny.supabase.co'; 
const SUPABASE_ANON_KEY = 'sb_publishable_PFShQDwJJldO64PUd3anOA_wCOuPOyn'; 
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

window.logout = function(event) {
    if (event) event.preventDefault();

    const overlay = document.createElement('div');
    overlay.style.cssText = `
        position: fixed; top: 0; left: 0; width: 100%; height: 100%;
        background: #122a15; z-index: 99999; display: flex;
        flex-direction: column; justify-content: center; align-items: center;
        font-family: 'Plus Jakarta Sans', sans-serif;
    `;
    overlay.innerHTML = `
        <i class="fa-solid fa-circle-notch fa-spin" style="font-size: 3rem; color: #4a90e2; margin-bottom: 20px;"></i>
        <h2 style="font-family: 'Outfit'; color: white; margin: 0;">Logging you out...</h2>
    `;
    document.body.appendChild(overlay);

    setTimeout(() => {
        sessionStorage.removeItem('isAdmin'); 
        localStorage.removeItem('residentName');
        localStorage.removeItem('userEmail');
        window.location.href = 'index.html';
    }, 1000); 
}

// SEAMLESS TOPBAR LOADER
document.addEventListener('DOMContentLoaded', async () => {
    const savedName = localStorage.getItem('residentName');
    const displayUser = document.getElementById('display-username');
    
    if (savedName && displayUser) {
        displayUser.innerText = savedName;
    }

    const { data: { session } } = await supabaseClient.auth.getSession();
    if (session) {
        const { data } = await supabaseClient
            .from('users')
            .select('full_name')
            .eq('email', session.user.email)
            .maybeSingle();
        
        if (data && displayUser) {
            displayUser.innerText = data.full_name;
            localStorage.setItem('residentName', data.full_name);
        }
    }
});

/* ========================================================= */
/* 2. INDEX.HTML (LOGIN & REGISTER LOGIC) */
/* ========================================================= */
if (document.getElementById('loginModal')) {
    
    window.openModal = function() { document.getElementById('loginModal').style.display = 'flex'; }
    window.closeModal = function() { document.getElementById('loginModal').style.display = 'none'; }
    
    window.onclick = function(event) { 
        const modal = document.getElementById('loginModal');
        if (event.target == modal) closeModal(); 
    }

    window.switchAuthTab = function(tab) {
        const loginForm = document.getElementById('loginForm');
        const registerForm = document.getElementById('registerForm');
        const tabLogin = document.getElementById('tab-login');
        const tabRegister = document.getElementById('tab-register');

        if (tab === 'login') {
            loginForm.style.display = 'block';
            registerForm.style.display = 'none';
            tabLogin.classList.add('active');
            tabRegister.classList.remove('active');
        } else {
            loginForm.style.display = 'none';
            registerForm.style.display = 'block';
            tabRegister.classList.add('active');
            tabLogin.classList.remove('active');
        }
    }

    window.processRegister = async function(event) {
        event.preventDefault();
        
        const name = document.getElementById('regName').value;
        const contact = document.getElementById('regContact').value;
        const address = document.getElementById('regAddress').value;
        const email = document.getElementById('regEmail').value.trim();
        const password = document.getElementById('regPass').value;
        const confirmPass = document.getElementById('regConfirmPass').value;

        // --- PASSWORD VALIDATION LOGIC ---
        const hasUpperCase = /[A-Z]/.test(password);
        const hasNumber = /[0-9]/.test(password);
        const isLongEnough = password.length >= 8;

        if (!isLongEnough || !hasUpperCase || !hasNumber) {
            showToast("Password must be at least 8 characters, include 1 uppercase letter, and 1 number.", "error");
            return; 
        }
        // -------------------------------------

        if (password !== confirmPass) { showToast("Passwords do not match!", "error"); return; }
        if (!residencyDocBase64) { showToast("Please upload a Proof of Residency.", "error"); return; }

        const submitBtn = event.target.querySelector('button[type="submit"]');
        const originalText = submitBtn.innerText;
        submitBtn.innerText = "Creating Account...";
        submitBtn.disabled = true;

        const { data: authData, error: authError } = await supabaseClient.auth.signUp({
            email: email,
            password: password,
            options: {
                data: { full_name: name, contact_number: contact, address: address }
            }
        });

        if (authError) {
            showToast("Error: " + authError.message, "error");
            submitBtn.innerText = originalText;
            submitBtn.disabled = false;
            return;
        }

        if (!authData.user) {
            showToast("Please check your email to confirm.", "success");
            submitBtn.innerText = originalText;
            submitBtn.disabled = false;
            return;
        }

        const { error: dbError } = await supabaseClient
            .from('users')
            .update({ residency_document: residencyDocBase64, verification_status: 'Pending' })
            .eq('email', email);

        if (dbError) {
            showToast("Account created, but failed to save document.", "error");
        } else {
            showToast("Account created! Please wait for Admin verification.", "success");
        }

        switchAuthTab('login');
        document.getElementById('loginEmail').value = email;
        document.getElementById('registerForm').reset();
        
        submitBtn.innerText = originalText;
        submitBtn.disabled = false;
    }

    window.processLogin = async function(event) {
        event.preventDefault();
        
        const email = document.getElementById('loginEmail').value.trim();
        const password = document.getElementById('loginPassword').value;

        // --- SECURITY FIX: We removed the hardcoded admin bypass here. ---
        // The system will now check the database for everyone's role to keep it secure.

        // 1. NORMAL LOGIN
        const { data, error } = await supabaseClient.auth.signInWithPassword({
            email: email,
            password: password
        });

        if (error) { showToast("Invalid email or password: " + error.message, "error"); return; }

        // 2. FETCH USER DATA INCLUDING ROLE AND VERIFICATION STATUS
        const { data: userData } = await supabaseClient
            .from('users').select('role, full_name, verification_status')
            .eq('email', email).maybeSingle();

        if (!userData) { showToast("User record not found.", "error"); return; }

        // --- ROUTING BY ROLE ---
        if (userData.role === 'Admin') {
            localStorage.setItem('residentName', userData.full_name);
            localStorage.setItem('userEmail', email);
            window.location.replace('admin.html'); // Admin goes to Dashboard
            return;
        }

        if (userData.role === 'Staff') {
            localStorage.setItem('residentName', userData.full_name);
            localStorage.setItem('userEmail', email);
            window.location.replace('admin_requests.html'); // Staff goes to Requests
            return;
        }

        // --- RESIDENT CHECK ---
        if (userData.verification_status === 'Verified') {
            localStorage.setItem('residentName', userData.full_name);
            localStorage.setItem('userEmail', email);
            window.location.replace('home.html');
        } else {
            await supabaseClient.auth.signOut();
            showToast("Your account is still pending for approval.", "info");
        }
    }
}

/* ========================================================= */
/* 4. CHATBOT.HTML LOGIC */
/* ========================================================= */
if (document.getElementById('chat-input')) {
    window.handleChatEnter = function(e) { if (e.key === 'Enter') sendMessage(); }
    window.sendMessage = async function() {
        const input = document.getElementById('chat-input'); 
        const text = input.value.trim(); 
        if (text === '') return;
        
        const chatBox = document.getElementById('chat-box');
        
        const userMsg = document.createElement('div'); 
        userMsg.className = 'message msg-user'; 
        userMsg.innerText = text; 
        chatBox.appendChild(userMsg);
        
        input.value = ''; 
        chatBox.scrollTop = chatBox.scrollHeight;

        const typingMsg = document.createElement('div'); 
        typingMsg.className = 'message msg-bot';
        typingMsg.innerHTML = `<i class="fa-solid fa-ellipsis fa-fade"></i> Thinking...`;
        chatBox.appendChild(typingMsg); 
        chatBox.scrollTop = chatBox.scrollHeight;

        try {
            const response = await fetch('http://localhost:3000/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: text })
            });

            const data = await response.json();
            
            chatBox.removeChild(typingMsg);
            
            const botMsg = document.createElement('div'); 
            botMsg.className = 'message msg-bot';
            botMsg.innerHTML = (data.reply || "Sorry, I couldn't understand that.").replace(/\n/g, '<br>'); 
            chatBox.appendChild(botMsg); 
            chatBox.scrollTop = chatBox.scrollHeight;

        } catch (error) {
            chatBox.removeChild(typingMsg);
            const errMsg = document.createElement('div'); 
            errMsg.className = 'message msg-bot';
            errMsg.style.color = '#e53e3e';
            errMsg.innerText = "Error: Could not connect to the AI service. Please make sure the backend server is running.";
            chatBox.appendChild(errMsg);
            chatBox.scrollTop = chatBox.scrollHeight;
        }
    }
}

/* ========================================================= */
/* 5. HOME.HTML LOGIC */
/* ========================================================= */
if (document.getElementById('totalPets')) {
    document.addEventListener('DOMContentLoaded', async () => {
        const { data: { session } } = await supabaseClient.auth.getSession();
        if (!session) return;
        const { count } = await supabaseClient.from('pets').select('*', { count: 'exact', head: true }).eq('user_id', session.user.id);
        if (count !== null) document.getElementById('totalPets').innerText = count;
    });
}

/* ========================================================= */
/* 6. CUSTOM TOAST NOTIFICATION LOGIC */
/* ========================================================= */
window.showToast = function(message, type = 'success') {
    const toast = document.createElement('div'); toast.className = `custom-toast ${type}`;
    let icon = '<i class="fa-solid fa-circle-check"></i>';
    if (type === 'error') icon = '<i class="fa-solid fa-circle-exclamation"></i>';
    if (type === 'info') icon = '<i class="fa-solid fa-circle-info"></i>';
    toast.innerHTML = `${icon}<span>${message}</span>`;
    document.body.appendChild(toast);
    setTimeout(() => { toast.classList.add('show'); }, 100);
    setTimeout(() => { toast.classList.remove('show'); setTimeout(() => { toast.remove(); }, 300); }, 3000);
}

/* ========================================================= */
/* 7. NOTIFICATION SYSTEM */
/* ========================================================= */
let notificationInterval = null;

window.toggleNotifications = async function() {
    const dropdown = document.getElementById('notificationDropdown');
    if (!dropdown) return;
    
    if (dropdown.style.display === 'none') {
        dropdown.style.display = 'block';
        await loadNotifications();
    } else {
        dropdown.style.display = 'none';
    }
}

window.loadNotifications = async function() {
    const list = document.getElementById('notificationList');
    const dot = document.getElementById('notificationDot');
    
    if (!list || !dot) return;

    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) return;

    const { data, error } = await supabaseClient
        .from('notifications')
        .select('*')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false })
        .limit(10);

    if (error) {
        list.innerHTML = '<div style="padding: 20px; text-align: center; color: #a0aec0; font-size: 0.85rem;">Could not load notifications.</div>';
        return;
    }

    const unreadCount = data.filter(n => !n.is_read).length;
    if (dot) {
        dot.style.display = unreadCount > 0 ? 'block' : 'none';
    }

    list.innerHTML = '';

    if (data.length === 0) {
        list.innerHTML = '<div style="padding: 30px 20px; text-align: center; color: #a0aec0; font-size: 0.85rem;"><i class="fa-solid fa-bell-slash" style="font-size: 1.5rem; margin-bottom: 8px; display: block;"></i> No notifications yet.</div>';
        return;
    }

    data.forEach(notif => {
        const item = document.createElement('div');
        item.style.cssText = `padding: 15px; border-bottom: 1px solid var(--border-color); cursor: pointer; transition: 0.2s; ${notif.is_read ? '' : 'background: #ebf8ff;'}`;
        item.onmouseover = () => item.style.background = '#f8fafc';
        item.onmouseout = () => item.style.background = notif.is_read ? 'white' : '#ebf8ff';
        
        const timeAgo = getTimeAgo(new Date(notif.created_at));

        item.innerHTML = `
            <div style="font-weight: 700; color: var(--text-dark); font-size: 0.85rem; margin-bottom: 4px;">${notif.title}</div>
            <div style="font-size: 0.8rem; color: var(--text-muted); line-height: 1.4;">${notif.message}</div>
            <div style="font-size: 0.7rem; color: #a0aec0; margin-top: 6px;"><i class="fa-solid fa-clock"></i> ${timeAgo}</div>
        `;
        
        item.onclick = () => { if (!notif.is_read) markAsRead(notif.notification_id); };
        list.appendChild(item);
    });
}

function getTimeAgo(date) {
    const seconds = Math.floor((new Date() - date) / 1000);
    if (seconds < 60) return "Just now";
    if (seconds < 3600) return Math.floor(seconds / 60) + " min ago";
    if (seconds < 86400) return Math.floor(seconds / 3600) + " hrs ago";
    return Math.floor(seconds / 86400) + " days ago";
}

async function markAsRead(notificationId) {
    await supabaseClient.from('notifications').update({ is_read: true }).eq('notification_id', notificationId);
    loadNotifications();
}

window.markAllAsRead = async function() {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) return;
    
    await supabaseClient.from('notifications').update({ is_read: true }).eq('user_id', session.user.id).eq('is_read', false);
    loadNotifications();
}

document.addEventListener('click', (e) => {
    const dropdown = document.getElementById('notificationDropdown');
    const bell = document.getElementById('notificationBell');
    if (dropdown && bell && !bell.contains(e.target) && !dropdown.contains(e.target)) {
        dropdown.style.display = 'none';
    }
});

// Safe notification check
if (document.getElementById('display-username') && !document.getElementById('loginModal')) {
    document.addEventListener('DOMContentLoaded', () => {
        setTimeout(() => {
            if (document.getElementById('notificationDropdown')) {
                loadNotifications();
                notificationInterval = setInterval(loadNotifications, 30000);
            }
        }, 1000);
    });
}