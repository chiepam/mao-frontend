/* ========================================================= */
/* DATABASE CONFIGURATION */
/* ========================================================= */
const SUPABASE_URL = 'https://royhfoitjlwucfaffsny.supabase.co'; 
const SUPABASE_ANON_KEY = 'sb_publishable_PFShQDwJJldO64PUd3anOA_wCOuPOyn'; 

// Initialize Supabase Client
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentAppId = null;

/* ========================================================= */
/* 1. FETCH APPLICATIONS */
/* ========================================================= */
async function loadApplications() {
    const tbody = document.getElementById('applicationsTableBody');
    if (!tbody) return; // Exit if not on admin page

    tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 20px;">Loading...</td></tr>';

    // 1. Get the sorting choice from the dropdown
    const sortDropdown = document.getElementById('sortDropdown');
    const sortBy = sortDropdown ? sortDropdown.value : 'newest';
    
    // 2. Determine sort direction (true = oldest first, false = newest first)
    const isAscending = sortBy === 'oldest';

    // 3. Fetch data with the chosen sorting
    const { data, error } = await supabaseClient
        .from('agricultural_applications')
        .select('*')
        .eq('status', 'Pending')
        .order('created_at', { ascending: isAscending }) 
        .limit(20);

    if (error) {
        console.error('Error fetching data:', error);
        tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: red;">Error loading data. Check console.</td></tr>`;
        return;
    }

    if (data.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align: center;">No pending applications found.</td></tr>`;
        return;
    }

    tbody.innerHTML = '';
    data.forEach(app => {
        const tr = document.createElement('tr');
        tr.style.borderBottom = '1px solid var(--border-color)';
        tr.innerHTML = `
            <td style="padding: 15px; font-weight: 600;">#${app.application_id}</td>
            <td style="padding: 15px;">${app.user_id}</td>
            <td style="padding: 15px;">${app.assistance_type}</td>
            <td style="padding: 15px;">${app.application_date}</td>
            <td style="padding: 15px;"><span class="status-badge status-orange">${app.status}</span></td>
            <td style="padding: 15px;">
                <button onclick="openReviewModal(${app.application_id}, '${app.user_id}', '${app.assistance_type}', '${app.supporting_document}')" style="background: #ebf8ff; color: var(--primary-accent); border: none; padding: 5px 10px; border-radius: 5px; cursor: pointer; font-weight: bold;">
                    Review Document
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

/* ========================================================= */
/* 2. REVIEW MODAL LOGIC */
/* ========================================================= */
function openReviewModal(appId, userId, type, docName) {
    currentAppId = appId;
    document.getElementById('modalUserId').innerText = userId;
    document.getElementById('modalAssistType').innerText = type;
    document.getElementById('modalDocName').innerText = docName || 'No document uploaded';
    document.getElementById('reviewModal').style.display = 'flex';
}

function closeReviewModal() {
    document.getElementById('reviewModal').style.display = 'none';
}

/* ========================================================= */
/* 3. APPROVE / REJECT LOGIC */
/* ========================================================= */
async function approveApplication() {
    if (!currentAppId) return;
    
    // 1. First, get the details of the application being approved
    const { data: appData, error: fetchError } = await supabaseClient
        .from('agricultural_applications')
        .select('*')
        .eq('application_id', currentAppId)
        .single();

    if (fetchError || !appData) {
        showToast('Error fetching application details.', 'error');
        return;
    }

    // 2. Find the matching item in the inventory based on the description
    const { data: itemData, error: itemError } = await supabaseClient
        .from('agricultural_inventory')
        .select('*')
        .eq('item_name', appData.description)
        .single();

    // 3. Update the Application Status to 'Approved'
    const { error: updateError } = await supabaseClient
        .from('agricultural_applications')
        .update({ status: 'Approved', remarks: 'Approved by Admin. Ready for pickup.' })
        .eq('application_id', currentAppId);

    if (updateError) {
        showToast('Error approving application.', 'error');
        return;
    }

    // 4. If it's an inventory item, deduct the stock
    if (itemData) {
        const requestedQty = appData.quantity || 1;
        const newStock = itemData.stock_quantity - requestedQty;

        // Update the inventory table
        await supabaseClient
            .from('agricultural_inventory')
            .update({ stock_quantity: newStock })
            .eq('agricultural_item_id', itemData.agricultural_item_id);
        
        showToast(`Approved! Deducted ${requestedQty} ${itemData.unit} from stock.`, 'success');
    } else {
        // If the item isn't in inventory (like a service), just approve it
        showToast('Application Approved Successfully!', 'success');
    }

    closeReviewModal();
    loadApplications(); // Refresh table
}

/* ========================================================= */
/* 4. INITIALIZE ON LOAD */
/* ========================================================= */
if (document.getElementById('applicationsTableBody')) {
    document.addEventListener('DOMContentLoaded', loadApplications);
}