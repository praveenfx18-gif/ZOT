
/* =========================================
   ZONAL OPERATIONS TRACKER
   SUPABASE DATABASE INTEGRATION
========================================= */

// 1. SUPABASE CONFIGURATION

const SUPABASE_URL = "https://hyyqjbabmyoelqhfezqk.supabase.co";

const SUPABASE_KEY = "sb_publishable_euocXYfY0SXAlIYMtVEYsA_8yntAN3t";

const dbClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);
function formatIndianPhone(phone) {
    const digits = String(phone || "").replace(/\D/g, "");

    if (digits.length !== 10) {
        throw new Error("Invalid mobile number. Enter 10 digits.");
    }

    return "+91" + digits;
}

async function sendPhoneLinkOTP() {
    try {
        const { data: { user }, error: sessionError } =
            await dbClient.auth.getUser();

        if (sessionError || !user) {
            showToast("Please log in first.");
            return;
        }

        const phone = formatIndianPhone(currentProfile?.phone);

        const { error } = await dbClient.auth.updateUser({
            phone: phone
        });

        if (error) throw error;

        showToast("OTP sent to your registered mobile number.");

    } catch (error) {
        console.error("PHONE LINK ERROR:", error);
        showToast(error.message || "Unable to send OTP.");
    }
}

async function verifyPhoneLinkOTP() {
    const phoneInput = formatIndianPhone(currentProfile?.phone);
    const token = document.getElementById("phoneLinkOTP").value.trim();

    if (!/^\d{6}$/.test(token)) {
        showToast("Enter the 6-digit OTP.");
        return;
    }

    try {
        const { error } = await dbClient.auth.verifyOtp({
            phone: phoneInput,
            token: token,
            type: "phone_change"
        });

        if (error) throw error;

        showToast("Mobile number verified successfully.");

    } catch (error) {
        console.error("PHONE OTP ERROR:", error);
        showToast(error.message || "OTP verification failed.");
    }
}

// PASSWORD RECOVERY LISTENER
dbClient.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
        showPasswordResetScreen();
    }
});

function showPasswordResetScreen() {
    if (document.getElementById("passwordResetOverlay")) return;

    document.body.insertAdjacentHTML("beforeend", `
        <div id="passwordResetOverlay" style="
            position:fixed; inset:0; z-index:999999;
            background:rgba(7,20,45,.72);
            display:flex; align-items:center; justify-content:center;
            padding:20px;">

            <div style="
                background:#fff; width:100%; max-width:400px;
                padding:28px; border-radius:18px;
                box-shadow:0 20px 60px rgba(0,0,0,.25);
                font-family:Arial,sans-serif;">

                <h2 style="color:#102b50;margin-top:0">
                    Reset Password
                </h2>

                <p style="color:#64748b">
                    Enter your new password below.
                </p>

                <input id="resetNewPassword" type="password"
                    placeholder="New password"
                    style="width:100%;box-sizing:border-box;padding:13px;
                    margin:10px 0;border:1px solid #ccd6e4;border-radius:9px">

                <input id="resetConfirmPassword" type="password"
                    placeholder="Confirm new password"
                    style="width:100%;box-sizing:border-box;padding:13px;
                    margin:10px 0;border:1px solid #ccd6e4;border-radius:9px">

                <button onclick="submitNewPassword()" style="
                    width:100%;padding:13px;margin-top:10px;
                    background:#1769e8;color:white;border:0;
                    border-radius:9px;font-weight:bold;cursor:pointer">
                    Update Password
                </button>

                <p id="resetPasswordMessage"
                    style="margin-top:14px;font-size:14px"></p>
            </div>
        </div>
    `);
}
async function submitNewPassword() {
    const newPassword =
        document.getElementById("resetNewPassword").value;

    const confirmPassword =
        document.getElementById("resetConfirmPassword").value;

    const message =
        document.getElementById("resetPasswordMessage");

    if (newPassword.length < 8) {
        message.style.color = "#dc2626";
        message.textContent =
            "Password must be at least 8 characters.";
        return;
    }

    if (newPassword !== confirmPassword) {
        message.style.color = "#dc2626";
        message.textContent = "Passwords do not match.";
        return;
    }

    message.style.color = "#64748b";
    message.textContent = "Updating password...";

    try {
        const { error } = await dbClient.auth.updateUser({
            password: newPassword
        });

        if (error) throw error;

        message.style.color = "#16a34a";
        message.textContent = "Password updated successfully!";

        setTimeout(async () => {
            await dbClient.auth.signOut();

            document.getElementById("passwordResetOverlay")
                ?.remove();

            const loginScreen = document.getElementById("loginScreen");
            const app = document.getElementById("app");

            if (loginScreen) loginScreen.style.display = "flex";
            if (app) app.style.display = "none";

            showToast("Password updated. Please log in.");
        }, 1200);

    } catch (error) {
        console.error("PASSWORD RESET ERROR:", error);

        message.style.color = "#dc2626";
        message.textContent =
            error.message || "Password update failed.";
    }
}

// 2. APPLICATION STATE

let currentUser = null;
let currentProfile = null;
let currentPage = "overview";
let forgotPasswordCooldown = false;
let forgotPasswordTimer = null;

let zonesCache = [];
let campusesCache = [];
let reportsCache = [];
let profilesCache = [];
let attendanceCache = [];
let depositCache = [];
let zoneAssignmentsCache = [];
let daysheetCache = [];
let cashClosingCache = [];

// 3. HELPERS

const $ = id => document.getElementById(id);

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function showToast(message) {
    const toast = $("toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    setTimeout(() => {
        toast.classList.remove("show");
    }, 3000);
}

function formatDate(date) {
    if (!date) return "—";

    return new Date(date).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

function titleCase(value) {
    return String(value || "")
        .replaceAll("_", " ")
        .replace(/\b\w/g, letter => letter.toUpperCase());
}

function getRoleName(role) {
    const names = {
        superadmin: "Super Admin",
        zonal: "Zonal Manager",
        assistant_zonal: "Assistant Zonal Manager",
        staff: "Campus Staff"
    };

    return names[role] || "User";
}

function isSuperAdmin() {
    return currentProfile?.role === "superadmin";
}
function canViewTransferHistory() {
    return (
        isSuperAdmin() ||
        currentProfile?.role === "zonal" ||
        currentProfile?.role === "assistant_zonal"
    );
}
function isZonal() {
    return ["zonal", "assistant_zonal"].includes(
        currentProfile?.role
    );
}

function isStaff() {
    return currentProfile?.role === "staff";
}


// 4. AUTHENTICATION

async function login(event) {
    event.preventDefault();

    const email = $("loginEmail").value.trim();
    const password = $("loginPassword").value;
    const button = $("loginBtn");

    if (!email || !password) {
        showToast("Enter email and password");
        return;
    }

    button.disabled = true;
    button.textContent = "Signing In...";

    try {
        const { data, error } =
            await dbClient.auth.signInWithPassword({
                email,
                password
            });

        if (error) throw error;

        await loadUserProfile(data.user);
        startLiveDataUpdates();

    } catch (error) {
        console.error(error);
        showToast(error.message || "Login failed");
    } finally {
        button.disabled = false;
        button.textContent = "Sign In →";
    }
}



async function loadUserProfile(authUser) {
    const { data, error } = await dbClient
        .from("profiles")
        .select("*")
        .eq("id", authUser.id)
        .maybeSingle();
console.log("AUTH USER ID:", authUser.id);
console.log("PROFILE DATA:", data);
    if (error) {
        console.error(error);
        await dbClient.auth.signOut();
        showToast("Unable to load your profile");
        return;
    }

    if (!data || !data.is_active) {
        await dbClient.auth.signOut();
        showToast("Your account is inactive or not configured");
        return;
    }

    currentUser = authUser;
    currentProfile = data;
setupAppBackButton();
    $("loginScreen").style.display = "none";
    $("app").style.display = "flex";

    updateUserInterface();

    await loadApplicationData();
    await goTo("overview");

    // Emergency notifications
    await loadEmergencyNotifications();
    startEmergencyNotificationUpdates();
}
async function verifyActiveSession() {
    if (!currentUser) return;

    const { data, error } = await dbClient
        .from("profiles")
        .select("is_active")
        .eq("id", currentUser.id)
        .maybeSingle();

    if (error || !data || !data.is_active) {
        await dbClient.auth.signOut();

        currentUser = null;
        currentProfile = null;

        $("app").style.display = "none";
        $("loginScreen").style.display = "flex";

        showToast("Your account is inactive. Please contact administrator.");
    }
    document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
        verifyActiveSession();
    }
});

window.addEventListener("focus", () => {
    verifyActiveSession();
});
}
async function logout() {
    const { error } = await dbClient.auth.signOut();

    if (error) {
        showToast(error.message);
        return;
    }
if (emergencyChannel) {
    await dbClient.removeChannel(emergencyChannel);
    emergencyChannel = null;
}
    currentUser = null;
    currentProfile = null;

    $("app").style.display = "none";
    $("loginScreen").style.display = "flex";

    $("loginForm").reset();
    showToast("Signed out successfully");
}

async function forgotPassword() {
    console.log("1. Forgot password clicked");

    const email = $("loginEmail").value.trim();

    if (!email) {
        showToast("Please enter your registered email first.");
        $("loginEmail").focus();
        return;
    }

    const button = $("forgotPasswordBtn");

    button.disabled = true;
    button.textContent = "Sending...";

    try {
        showToast("Sending password reset email...");

        const { data, error } =
            await dbClient.auth.resetPasswordForEmail(email, {
                redirectTo: "https://praveenfx18-gif.github.io/ZOT/index.html"
            });

        console.log("RESET RESPONSE:", data);
        console.log("RESET ERROR:", error);

        if (error) {
            if (error.status === 429 ||
                error.code === "over_email_send_rate_limit") {
                showToast(
                    "Too many reset requests. Please wait and try again later."
                );
            } else {
                showToast(error.message || "Unable to send reset email.");
            }

            return;
        }

        showToast("Reset link requested. Please check your email.");

    } catch (err) {
        console.error("RESET EXCEPTION:", err);
        showToast("Something went wrong. Please try again later.");

    } finally {
        button.disabled = false;
        button.textContent = "Forgot Password?";
    }
}
function formatIndianPhone(phone) {
    const digits = String(phone || "").replace(/\D/g, "");

    if (digits.length !== 10) {
        throw new Error("Invalid registered mobile number");
    }

    return "+91" + digits;
}
// 5. USER INTERFACE

function updateUserInterface() {
    const name = currentProfile.full_name || "User";
    const role = getRoleName(currentProfile.role);
    const initial = name.charAt(0).toUpperCase();
    const photoUrl = currentProfile.avatar_url || "";

    $("sidebarUserName").textContent = name;
    $("sidebarUserRole").textContent = role;
    $("userName").textContent = name;
    $("userRole").textContent = role;

    function setProfileAvatar(elementId) {
        const avatar = $(elementId);

        if (!avatar) return;

        avatar.textContent = initial;
        avatar.classList.add("zot-profile-avatar");

        if (photoUrl) {
            const img = document.createElement("img");

            img.src = photoUrl;
            img.alt = "Profile photo";
            img.className = "zot-profile-avatar-img";

            img.onerror = () => {
                avatar.textContent = initial;
            };

            avatar.textContent = "";
            avatar.appendChild(img);
        }
    }

    setProfileAvatar("sidebarAvatar");
    setProfileAvatar("topbarAvatar");

    $("currentDate").textContent =
        new Date().toLocaleDateString("en-IN", {
            weekday: "short",
            day: "2-digit",
            month: "short",
            year: "numeric"
        });

    configureNavigation();
}


const CAMPUS_PROBLEM_CATEGORIES = [
    "Electrical",
    "Plumbing",
    "Internet",
    "Computer",
    "Furniture",
    "Maintenance",
    "Other"
];

const CAMPUS_PROBLEM_STATUSES = [
    "reported",
    "under_review",
    "in_progress",
    "resolved",
    "closed"
];


function configureNavigation() {
const allowed = {
    superadmin: [
        "overview", "zones", "campuses",
        "staff", "addstaff", "reports",
        "backup", "audits", "staffmanagement",
        "cashclosing", "transferhistory",
        "campusproblems", "leaves"
    ],
    
    zonal: [
        "overview", "zones", "campuses",
        "staff", "addstaff", "reports",
        "backup", "audits", "staffmanagement",
        "cashclosing", "transferhistory",
        "campusproblems", "leaves"
    ],
    
    assistant_zonal: [
        "overview", "zones", "campuses",
        "staff", "addstaff", "reports",
        "backup", "audits", "staffmanagement",
        "cashclosing", "transferhistory",
        "campusproblems",  "leaves"
    ],
    
    staff: [
        "overview", "staffattendance", "depositslip",
        "newreport", "myreports", "cashclosing",
        "daysheet",  "myproblems", "leaves"
    ]
};
    
    const pages = allowed[currentProfile?.role] || [];
    
    document.querySelectorAll("[data-page]").forEach(button => {
        button.style.display =
            pages.includes(button.dataset.page) ? "flex" : "none";
    });
}
// ================================
// ZOT DATA LOADER FUNCTIONS
// ================================

function showDataLoader(message = "Syncing ZOT data...") {
    const loader = document.getElementById("zotDataLoader");
    const messageElement = document.getElementById("zotLoaderMessage");

    if (!loader) return;

    if (messageElement) {
        messageElement.textContent = message;
    }

    loader.classList.add("active");
}

function hideDataLoader() {
    const loader = document.getElementById("zotDataLoader");

    if (!loader) return;

    loader.classList.remove("active");
}
// 6. LOAD DATABASE DATA
async function loadApplicationData() {
    
    showDataLoader("Syncing ZOT data...");
    
    try {
        await Promise.all([
            loadZones(),
            loadCampuses(),
            loadProfiles(),
            loadReports(),
            loadAttendance(),
            loadDepositSlips(),
            loadZoneAssignments(),
            loadCashClosingReports(),
            loadDaysheetSubmissions(),
        ]);
        
    } catch (error) {
        console.error("Application data loading error:", error);
        
    } finally {
        hideDataLoader();
    }
}
async function loadZones() {
    const { data, error } = await dbClient
        .from("zones")
        .select("*")
        .order("zone_name");

    if (error) {
        console.error("Zones:", error);
        zonesCache = [];
        return;
    }

    zonesCache = data || [];
}


async function loadCampuses() {
    const { data, error } = await dbClient
        .from("campuses")
        .select("*")
        .order("campus_name");

    if (error) {
        console.error("Campuses:", error);
        campusesCache = [];
        return;
    }

    campusesCache = data || [];
}
async function loadZoneAssignments() {
    const { data, error } = await dbClient
        .from("zone_memberships")
        .select("*");
    
    if (error) {
        console.error("ZONE MEMBERSHIPS ERROR:", error);
        zoneAssignmentsCache = [];
        return;
    }
    
    zoneAssignmentsCache = data || [];
    console.log("Zone memberships loaded:", zoneAssignmentsCache);
}

async function loadProfiles() {
    if (isStaff()) {
        profilesCache = [currentProfile];
        return;
    }

    const { data, error } = await dbClient
        .from("profiles")
        .select("*")
        .order("full_name");

    if (error) {
        console.error("Profiles:", error);
        profilesCache = [];
        return;
    }

    profilesCache = data || [];
    console.log("Profiles loaded:", profilesCache.length);
console.table(profilesCache.map(p => ({
    name: p.full_name,
    role: p.role,
    active: p.is_active
})));
}


async function loadReports() {
    let query = dbClient
        .from("reports")
        .select("*")
        .order("created_at", { ascending: false });

    if (isStaff()) {
        query = query.eq("staff_id", currentUser.id);
    }

    const { data, error } = await query;

    if (error) {
        console.error("Reports:", error);
        reportsCache = [];
        return;
    }

    reportsCache = data || [];
}

async function loadAttendance() {
    const role = currentProfile?.role;
    
    if (!["superadmin", "zonal", "assistant_zonal", "staff"].includes(role)) {
        attendanceCache = [];
        return;
    }
    
    if (role === "staff" && !currentUser?.id) {
        attendanceCache = [];
        return;
    }
    
    let query = dbClient
        .from("staff_attendance")
        .select(`
            *,
            staff:profiles!staff_attendance_staff_id_fkey(
                full_name,
                department
            ),
            campus:campuses!staff_attendance_campus_id_fkey(
                campus_name
            )
        `);
    
    if (role === "staff") {
        query = query.eq("staff_id", currentUser.id);
    }
    
    const { data, error } = await query
        .order("in_time", { ascending: false });
    
    if (error) {
        console.error("Attendance loading error:", error);
        attendanceCache = [];
        return;
    }
    
    attendanceCache = data || [];
}
// 7. PAGE NAVIGATION


async function goTo(page) {
    const allowed = {
        superadmin: [
            "overview", "zones", "campuses",
            "staff", "addstaff", "reports",
            "backup", "audits", "staffmanagement",
            "cashclosing", "transferhistory",
            "campusproblems"
            ,"leaves","tasks"
        ],

zonal: [
    "overview", "zones", "campuses",
    "staff", "addstaff", "reports",
    "backup", "audits", "staffmanagement",
    "cashclosing", "transferhistory",
    "campusproblems", "leaves","tasks"
],

assistant_zonal: [
    "overview", "zones", "campuses",
    "staff", "addstaff", "reports",
    "backup", "audits", "staffmanagement",
    "cashclosing", "transferhistory",
    "campusproblems", "leaves","tasks"
],

        staff: [
            "overview",
            "staffattendance",
            "depositslip",
            "newreport",
            "myreports",
            "cashclosing",
            "daysheet",
"myproblems","leaves","tasks"
        ]
        
    };

    if (!(allowed[currentProfile?.role] || []).includes(page)) {
        showToast("You don't have permission to open this page");
        return;
    }

    currentPage = page;

    document.querySelectorAll("[data-page]").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.page === page
        );
    });

    // CLOSE MOBILE SIDEBAR
    const sidebar = $("sidebar");

    if (sidebar) {
        sidebar.classList.remove("open");
    }

    document.body.classList.remove("sidebar-open");

    const titles = {
        overview: ["Overview", "Monitor your operations"],
        zones: ["Zone Management", "Manage operational zones"],
        campuses: ["Campus Management", "View campus information"],
        staff: ["Staff Management", "View staff accounts"],
        reports: ["All Reports", "Review submitted reports"],
        newreport: ["Submit Report", "Submit your daily work report"],
        myreports: ["My Reports", "View your submitted reports"],
        backup: ["Backup & Export", "Export available records"],

        staffattendance: [
            "Staff Attendance",
            "Submit your campus arrival attendance"
        ],

        depositslip: [
            "Deposit Slip",
            "Upload deposit slip and enter amounts"
        ],

        audits: [
            "Campus Audits",
            "Upload and manage campus audit records"
        ],

        addstaff: [
            "Add Staff",
            "Create and manage staff accounts"
        ],

        staffmanagement: [
            "Staff Management",
            "Manage staff profiles and campus assignments"
        ],

        cashclosing: [
            "Cash & Closing Report",
            "Submit and manage daily cash closing details"
        ],

        daysheet: [
            "Daysheet Submission",
            "Upload your daily daysheet images"
        ],

        transferhistory: [
            "Staff Transfer History",
            "Track staff campus transfers"
        ],
        campusproblems: [
    "Campus Problems",
    "Manage reported campus issues"
],

myproblems: [
    "My Campus Problems",
    "Track your reported issues"
],
leaves: [
    "Leave Management",
    "Staff leave applications and approvals"
],
tasks: [
    "Task Management",
    "Assign tasks and track campus progress"
],
    };

    $("pageTitle").textContent = titles[page][0];
    $("pageSubtitle").textContent = titles[page][1];

    const content = $("pageContent");

    content.innerHTML = `
        <div class="loading-screen">Loading...</div>
    `;

    if (page === "overview") renderOverview();
    if (page === "zones") renderZones();
    if (page === "campuses") renderCampuses();
    if (page === "staff") renderStaff();
    if (page === "reports") renderReports();
    if (page === "newreport") renderNewReport();
    if (page === "myreports") renderMyReports();
    if (page === "backup") renderBackup();

    if (page === "staffattendance") {
        renderStaffAttendance();
    }

    if (page === "depositslip") {
        renderDepositSlip();
    }

    if (page === "audits") {
        renderAudits();
    }

    if (page === "addstaff") {
        renderAddStaff();
    }

    if (page === "staffmanagement") {
        renderStaffManagement();
    }

    if (page === "cashclosing") {
        if (isStaff()) {
            renderCashClosing();
        } else {
            renderCashClosingReports();
        }
    }

    if (page === "daysheet") {
        renderDaysheetSubmission();
    }

    if (page === "transferhistory") {
        renderTransferHistory();
    }
    if (page === "campusproblems") {
    renderCampusProblems();
}

if (page === "myproblems") {
    renderMyCampusProblems();
}
if (page === "leaves") {
    renderLeaves();
}
if (page === "tasks") {
    renderTasks();
}
}

function renderStaffAttendance() {
    if (!isStaff()) {
        showToast("Staff access only");
        return;
    }

    const now = new Date();

    const timeText = now.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
        timeZone: "Asia/Kolkata"
    });

    $("pageContent").innerHTML = `
        <div class="page-heading">
            <h1>Staff Attendance</h1>
            <p>Record your campus arrival</p>
        </div>

        <div class="card attendance-card">
            <h2>Morning Attendance</h2>

            <div class="attendance-time-box">
                <span>IN TIME</span>
                <h1>${timeText}</h1>
                <p>India Standard Time</p>
            </div>

            <form id="attendanceForm">

                <label for="attendancePhoto">
                    Upload GPS-tagged Photo
                </label>

                <input
                    type="file"
                    id="attendancePhoto"
                    accept="image/jpeg,image/png,image/webp"
                    required
                >

                <div id="attendancePhotoPreview"></div>

                <div id="attendanceGPSInfo">
                    Select your GPS-tagged photo.
                </div>

<button type="button" id="attendanceSubmitBtn"
    >
    Submit Attendance
</button>

            </form>
        </div>
    `;

$("attendanceSubmitBtn").addEventListener("click", function(event) {
    alert("SUBMIT FUNCTION CALLING");
    
    submitStaffAttendance(event).catch(error => {
        console.error("Submit function error:", error);
        alert("ERROR: " + error.message);
    });
});
}




    // ZOT MOBILE BACK BUTTON CONTROL
let zotBackHandlerReady = false;

function setupAppBackButton() {
    if (zotBackHandlerReady) return;

    zotBackHandlerReady = true;

    history.pushState({ zotApp: true }, "", location.href);

    window.addEventListener("popstate", function () {

        if (currentPage !== "overview") {
            goTo("overview");
        } else {
            const exitApp = confirm("Do you want to leave ZOT?");
            if (!exitApp) {
                history.pushState(
                    { zotApp: true },
                    "",
                    location.href
                );
            }
        }

        if (currentPage !== "overview") {
            history.pushState(
                { zotApp: true },
                "",
                location.href
            );
        }
    });
}


async function loadYesterdayFinancialSummary() {
    const container = document.getElementById(
        "yesterdayFinancialSummary"
    );

    if (!container || !isStaff() || !currentProfile?.id) return;

    try {
        container.innerHTML = `
            <p class="zot-empty-reports">Loading latest financial history...</p>
        `;

        // Get the latest submitted report date
        const { data: latest, error: latestError } = await dbClient
            .from("cash_closing_reports")
            .select("report_date, created_at")
            .eq("staff_id", currentProfile.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();

        if (latestError) throw latestError;

        if (!latest) {
            container.innerHTML = `
                <p class="zot-empty-reports">
                    No financial submissions found.
                </p>
            `;
            return;
        }

        const latestDate = latest.report_date;

        // Fetch all cash closing reports for that date
        const { data: reports, error: reportsError } = await dbClient
            .from("cash_closing_reports")
            .select(`
                report_date,
                created_at,
                pocket_money_balance,
                cash_payment,
                card_payment,
                expenditure_balance,
                day_sheet_status,
                pocket_money_closing_status
            `)
            .eq("staff_id", currentProfile.id)
            .eq("report_date", latestDate)
            .order("created_at", { ascending: false });

        if (reportsError) throw reportsError;

        // Fetch deposits submitted for the same date
        const { data: deposits, error: depositsError } = await dbClient
            .from("deposit_slips")
            .select(`
                sri_vasista_amount,
                varsity_south_amount,
                rank_guru_amount
            `)
            .eq("staff_id", currentProfile.id)
            .eq("deposit_date", latestDate);

        if (depositsError) throw depositsError;

        // Calculate total deposit
        const totalDeposit = (deposits || []).reduce(
            (total, item) =>
                total +
                Number(item.sri_vasista_amount || 0) +
                Number(item.varsity_south_amount || 0) +
                Number(item.rank_guru_amount || 0),
            0
        );

        const money = value =>
            value == null
                ? "—"
                : Number(value).toLocaleString("en-IN", {
                    style: "currency",
                    currency: "INR",
                    maximumFractionDigits: 2
                });

        const displayDate = new Date(latestDate + "T00:00:00")
            .toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "long",
                year: "numeric"
            });

        const dateTime = value => {
            if (!value) return "—";

            return new Date(value).toLocaleTimeString("en-IN", {
                timeZone: "Asia/Kolkata",
                hour: "2-digit",
                minute: "2-digit",
                hour12: true
            });
        };

        container.innerHTML = `
            <div class="zot-financial-history">

                <div class="zot-financial-history-heading">
                    <strong>Latest Submitted History</strong>
                    <span>${escapeHTML(displayDate)}</span>
                </div>

                ${reports.map((report, index) => `
                    <article class="zot-financial-history-item">

                        <div class="zot-financial-history-header">
                            <strong>Submission ${index + 1}</strong>
                            <small>${dateTime(report.created_at)}</small>
                        </div>

                        <div class="zot-financial-grid">

                            <article class="zot-financial-card">
                                <span>💰 Pocket Money Closing Balance</span>
                                <strong>${money(report.pocket_money_balance)}</strong>
                            </article>

                            <article class="zot-financial-card">
                                <span>💵 Income - Cash</span>
                                <strong>${money(report.cash_payment)}</strong>
                            </article>

                            <article class="zot-financial-card">
                                <span>💳 Income - Card</span>
                                <strong>${money(report.card_payment)}</strong>
                            </article>

                            <article class="zot-financial-card">
                                <span>📉 Expenditure Balance</span>
                                <strong>${money(report.expenditure_balance)}</strong>
                            </article>

                            <article class="zot-financial-card">
                                <span>📄 Day Sheet Status</span>
                                <strong>${escapeHTML(report.day_sheet_status || "—")}</strong>
                            </article>

                            <article class="zot-financial-card">
                                <span>🔐 Pocket Money Closing Status</span>
                                <strong>${escapeHTML(report.pocket_money_closing_status || "—")}</strong>
                            </article>

                        </div>
                    </article>
                `).join("")}

                <article class="zot-financial-card zot-history-deposit">
                    <span>🏦 Total Cash Deposit Amount</span>
                    <strong>${money(totalDeposit)}</strong>
                </article>

            </div>
        `;

    } catch (error) {
        console.error("Latest Financial History Error:", error);

        container.innerHTML = `
            <p class="zot-empty-reports">
                Unable to load financial history.
            </p>
        `;
    }
}


// 8. OVERVIEW


function renderOverview() {
    const pending = reportsCache.filter(
        report => report.status === "pending"
    ).length;

    const reviewed = reportsCache.filter(
        report => report.status === "reviewed"
    ).length;

    const returned = reportsCache.filter(
        report => report.status === "returned"
    ).length;

    const staffCount = profilesCache.filter(
        profile => profile.role === "staff"
    ).length;

    const campusCount = campusesCache.length;

    const today = new Date().toLocaleDateString("en-IN", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric"
    });

    const cards = isStaff()
        ? [
            ["My Reports", reportsCache.length, "file-text", "blue"],
            ["Pending", pending, "clock", "orange"],
            ["Reviewed", reviewed, "check-circle", "green"],
            ["Returned", returned, "corner-up-left", "red"]
        ]
        : [
            ["Total Reports", reportsCache.length, "chart-bar", "blue"],
            ["Pending Reports", pending, "clock", "orange"],
            ["Reviewed Reports", reviewed, "check-circle", "green"],
            ["Staff Members", staffCount, "users", "purple"],
            ["Total Campuses", campusCount, "building-2", "gold"]
        ];

    const iconMap = {
        "file-text": "🧾",
        "clock": "⏰",
        "check-circle": "✅",
        "corner-up-left": "↪️",
        "chart-bar": "📈",
        "users": "👤",
        "building-2": "🏫"
    };

// ROLE-BASED DASHBOARD QUICK ACTIONS

const quickActions = isStaff()
    ? [
        ["New Report", "newreport", "📝"],
        ["Attendance", "staffattendance", "🕒"],
        ["Deposit Slip", "depositslip", "💰"],
        ["Daysheet", "daysheet", "📄"],
        ["My Reports", "myreports", "📊"],
        ["Cash Closing", "cashclosing", "💵"],
        ["Leave Management", "leaves", "📅"],
        ["My Problems", "myproblems", "🔧"]
    ]
    : [
        ["Add Staff", "addstaff", "👤"],
        ["Staff Management", "staffmanagement", "👥"],
        ["Review Reports", "reports", "📋"],
        ["Campus Audits", "audits", "🏫"],
        ["Transfer History", "transferhistory", "🔄"],
        ["Campus Problems", "campusproblems", "🔧"],
        ["Leave Management", "leaves", "📅"],
        ["Cash Closing", "cashclosing", "💰"]
    ];
// RECENT 5 REPORTS

const recentReports = reportsCache.slice(0, 5);

const recentReportsHTML = recentReports.length
    ? recentReports.map(report => {
        const campus = campusesCache.find(
            c => c.id === report.campus_id
        );

        const staff = profilesCache.find(
            p => p.id === report.staff_id
        );

        const reportDate = report.report_date
            ? new Date(report.report_date + "T00:00:00")
                .toLocaleDateString("en-IN")
            : "—";

        const status = (report.status || "pending").toLowerCase();

        return `
            <div class="zot-recent-report">
                <div class="zot-report-info">
                    <strong>
                        ${escapeHTML(report.work_title || "Untitled Report")}
                    </strong>

                    <span>
                        ${escapeHTML(campus?.campus_name || "Campus")}
                        ·
                        ${escapeHTML(staff?.full_name || "Staff")}
                    </span>

                    <small>
                        Report #${escapeHTML(String(report.report_number || "—"))}
                        · ${escapeHTML(reportDate)}
                    </small>
                </div>

                <span class="zot-report-status ${escapeHTML(status)}">
                    ${escapeHTML(status)}
                </span>
            </div>
        `;
    }).join("")
    : `<p class="zot-empty-reports">No reports available yet.</p>`;
    $("pageContent").innerHTML = `
        <div class="zot-dashboard">

            <section class="zot-welcome">
                <div class="zot-welcome-content">
                    <span class="zot-eyebrow">
                        ZOT / COMMAND CENTER
                    </span>

                    <h1>
                        Welcome back,
                        ${escapeHTML(currentProfile?.full_name || "User")}
                    </h1>

                    <p>
                        ${escapeHTML(getRoleName(currentProfile?.role))}
                        <span>•</span>
                        Here's your operations overview
                    </p>
                </div>

                <div class="zot-date-card">
                    <span> TODAY </span>
                    <strong>${escapeHTML(today)}</strong>
                </div>
            </section>

            <section class="zot-section">
                <div class="zot-section-heading">
                    <div>
                        <h2>Overview</h2>
                        <p>Key operational statistics</p>
                    </div>

                    <span class="zot-live-indicator">
                        <i></i> Dashboard
                    </span>
                </div>

                <div class="zot-kpi-grid">
                    ${cards.map((card, index) => `
                        <article
                            class="zot-kpi-card zot-${card[3]}"
                            style="animation-delay:${index * 80}ms"
                        >
                            <div class="zot-kpi-top">
                                <span>${card[0]}</span>
                                <div class="zot-kpi-icon">
                                    ${iconMap[card[2]]}
                                </div>
                            </div>

                            <h3
                                class="animated-counter"
                                data-count="${Number(card[1]) || 0}"
                            >0</h3>

                            <div class="zot-kpi-bottom">
                                <span>Current records</span>
                                <span class="zot-kpi-line"></span>
                            </div>
                        </article>
                    `).join("")}
                </div>
            </section>
<!-- RECENT REPORTS -->

<section class="zot-section">

    <div class="zot-section-heading">
        <div>
            <h2>Recent Reports</h2>
            <p>Latest submitted work reports</p>
        </div>

        <button
            type="button"
            class="zot-view-all"
            onclick="goTo('${isStaff() ? "myreports" : "reports"}')"
        >
            View All →
        </button>
    </div>

    <div class="zot-recent-reports-list">
        ${recentReportsHTML}
    </div>

</section>
<!-- PENDING TASKS -->

<section class="zot-section">

    <div class="zot-section-heading">
        <div>
            <h2>Pending Tasks</h2>
            <p>Items that need your attention</p>
        </div>
    </div>

    <div class="zot-pending-tasks">

        <div class="zot-pending-task"
             onclick="goTo('${isStaff() ? "myreports" : "reports"}')">

            <span class="zot-task-icon">📋</span>

            <div class="zot-task-info">
                <strong>Pending Reports</strong>
                <small>Reports awaiting review</small>
            </div>

            <span class="zot-task-count">${pending}</span>
        </div>

        <div class="zot-pending-task"
             onclick="goTo('${isStaff() ? "myreports" : "reports"}')">

            <span class="zot-task-icon">↩️</span>

            <div class="zot-task-info">
                <strong>Returned Reports</strong>
                <small>Reports requiring attention</small>
            </div>

            <span class="zot-task-count">${returned}</span>
        </div>

        <div class="zot-pending-task"
             onclick="goTo('leaves')">

            <span class="zot-task-icon">📅</span>

            <div class="zot-task-info">
                <strong>Pending Leave Requests</strong>
                <small>Leave applications awaiting review</small>
            </div>

            <span class="zot-task-count" id="pendingLeaveCount">—</span>
        </div>

    </div>

</section>

${isStaff() ? `
<section class="zot-section">

    <div class="zot-section-heading">
        <div>
            <h2>Last Closing Financial Summary</h2>
            <p>Last Day cash closing and deposit details</p>
        </div>
        <span class="zot-live-indicator">Last Day</span>
    </div>

    <div id="yesterdayFinancialSummary">
        <p class="zot-empty-reports">Loading Last Closing details...</p>
    </div>

</section>
` : ""}

            <section class="zot-section">
                <div class="zot-section-heading">
                    <div>
                    ${!isStaff() ? `
<section class="zot-section">

    <div class="zot-section-heading">
        <div>
            <h2>Overall GRN Status</h2>
            <p>Combined latest GRN status across campuses</p>
        </div>
        <span class="zot-live-indicator">All Campuses</span>
    </div>

    <article class="zot-chart-card">
        <div id="dashboardGRNChart">
            <p class="zot-empty-reports">Loading GRN status...</p>
        </div>
    </article>

</section>
` : ""}
                        <h2>Analytics & Performance</h2>
                        <p>Monitor reporting activity and campus performance</p>
                    </div>
                </div>

                <div class="zot-analytics-grid">

                    <article class="zot-chart-card">
                        <div class="zot-chart-heading">
                            <div>
                                <h3>Campus Performance</h3>
                                <p>Campus-wise report status</p>
                            </div>
                            <span class="zot-chart-symbol">▦</span>
                        </div>

                        <div class="chart-scroll-wrapper">
                            <div class="chart-fixed-size">
                                <canvas id="campusPerformanceChart"></canvas>
                            </div>
                        </div>
                    </article>

                    <article class="zot-chart-card">
                        <div class="zot-chart-heading">
                            <div>
                                <h3>Monthly Reports Trend</h3>
                                <p>Reporting activity over time</p>
                            </div>
                            <span class="zot-chart-symbol">↗</span>
                        </div>

                        <div class="monthly-chart-container">
                            <canvas id="monthlyReportsChart"></canvas>
                        </div>
                    </article>

                </div>
            </section>

            <section class="zot-section">
                <div class="zot-section-heading">
                    <div>
                        <h2>System Highlights</h2>
                        <p>Your centralized operations workspace</p>
                    </div>
                </div>

                <div class="zot-highlights-grid">

                    <article class="zot-highlight-card">
                        <div class="zot-highlight-icon">⌘</div>
                        <div>
                            <h3>Centralized Management</h3>
                            <p>
                                Manage institutional operations
                                from one workspace.
                            </p>
                        </div>
                    </article>

                    <article class="zot-highlight-card">
                        <div class="zot-highlight-icon">♧</div>
                        <div>
                            <h3>Role-Based Security</h3>
                            <p>
                                Access modules according to
                                your assigned permissions.
                            </p>
                        </div>
                    </article>

                </div>
            </section>

            <footer class="zot-dashboard-footer">
                ZOT · Zonal Operations Tracker
                <span>Professional Operations Workspace</span>
            </footer>

        </div>
    `;
    
loadDashboardPendingLeaves();
loadYesterdayFinancialSummary();
loadDashboardTaskSummary();
renderCampusPerformanceChart();
renderMonthlyReportsChart();
if (!isStaff()) {
    renderDashboardGRNStatus();
}
    document.querySelectorAll(".animated-counter").forEach(counter => {
        const target = Number(counter.dataset.count) || 0;
        const duration = 1000;
        const startTime = performance.now();

        function animate(now) {
            const progress = Math.min(
                (now - startTime) / duration,
                1
            );

            const eased = 1 - Math.pow(1 - progress, 3);

            counter.textContent = Math.floor(target * eased);

            if (progress < 1) {
                requestAnimationFrame(animate);
            } else {
                counter.textContent = target;
            }
        }

        requestAnimationFrame(animate);
    });
}
async function renderDashboardGRNStatus() {
    const chartContainer = $("dashboardGRNChart");
    if (!chartContainer) return;
    
    try {
        // 1. Active campuses only
        const activeCampuses = (campusesCache || []).filter(
            campus => campus.is_active === true
        );
        
        if (!activeCampuses.length) {
            chartContainer.innerHTML =
                `<p class="zot-empty-reports">No active campuses found.</p>`;
            return;
        }
        
        // 2. Fetch GRN reports
        const { data, error } = await dbClient
            .from("cash_closing_reports")
            .select("campus_id, grn_status, report_date, updated_at")
            .order("report_date", { ascending: false })
            .order("updated_at", { ascending: false });
        
        if (error) throw error;
        
        // 3. Latest report per campus
        const latestByCampus = new Map();
        
        (data || []).forEach(report => {
            if (!report.campus_id) return;
            
            if (!latestByCampus.has(report.campus_id)) {
                latestByCampus.set(report.campus_id, report);
            }
        });
        
        // 4. Missing GRN = 0%
        let totalGRN = 0;
        
        activeCampuses.forEach(campus => {
            const report = latestByCampus.get(campus.id);
            const value = Number(report?.grn_status ?? 0);
            
            if (Number.isFinite(value) && value >= 0 && value <= 100) {
                totalGRN += value;
            }
        });
        
        // 5. Overall percentage includes every active campus
        const overallGRN = totalGRN / activeCampuses.length;
        const remaining = 100 - overallGRN;
        
        chartContainer.innerHTML = `
            <div style="display:flex;align-items:center;gap:24px;flex-wrap:wrap;">
                <div style="
                    width:170px;
                    height:170px;
                    border-radius:50%;
                    background:conic-gradient(
                        #1769e8 0% ${overallGRN}%,
                        #e8edf5 ${overallGRN}% 100%
                    );
                    display:grid;
                    place-items:center;
                    flex-shrink:0;
                ">
                    <div style="
                        width:112px;
                        height:112px;
                        border-radius:50%;
                        background:white;
                        display:grid;
                        place-items:center;
                        text-align:center;
                    ">
                        <div>
                            <strong style="font-size:25px;color:#071a36;">
                                ${overallGRN.toFixed(2)}%
                            </strong>
                            <div style="font-size:11px;color:#64748b;">
                                Overall GRN
                            </div>
                        </div>
                    </div>
                </div>

                <div>
                    <h3>Overall GRN Status</h3>
                    <p>Active campuses: <strong>${activeCampuses.length}</strong></p>
                    <p>Combined GRN: <strong>${overallGRN.toFixed(2)}%</strong></p>
                    <p>Remaining: <strong>${remaining.toFixed(2)}%</strong></p>
                    <p style="color:#64748b;font-size:12px;">
                        Campuses without a submitted GRN report count as 0%.
                    </p>
                </div>
            </div>
        `;
        
    } catch (error) {
        console.error("Dashboard GRN:", error);
        chartContainer.innerHTML =
            `<p class="zot-empty-reports">Unable to load GRN status.</p>`;
    }
}
async function loadDashboardPendingLeaves() {
    try {
        let query = dbClient
            .from("staff_leaves")
            .select("id", { count: "exact", head: true })
            .eq("status", "pending");
        
        if (isStaff()) {
            query = query.eq("staff_id", currentProfile.id);
        }
        
        const { count, error } = await query;
        
        if (error) throw error;
        
        const element = document.getElementById(
            "pendingLeaveCount"
        );
        
        if (element) {
            element.textContent = count || 0;
        }
        
    } catch (error) {
        console.error("Dashboard Leave Count:", error);
    }
}
function renderMonthlyReportsChart() {
    const canvas = $("monthlyReportsChart");

    if (!canvas || typeof Chart === "undefined") return;

    if (window.monthlyReportsChartInstance) {
        window.monthlyReportsChartInstance.destroy();
    }

    const months = [];

    for (let i = 5; i >= 0; i--) {
        const date = new Date();
        date.setDate(1);
        date.setMonth(date.getMonth() - i);

        months.push({
            year: date.getFullYear(),
            month: date.getMonth(),
            label: date.toLocaleDateString("en-IN", {
                month: "short",
                year: "numeric"
            }),
            total: 0,
            reviewed: 0,
            pending: 0
        });
    }

    reportsCache.forEach(report => {
        if (!report.report_date) return;

        const parts = String(report.report_date).slice(0, 10).split("-");

        if (parts.length !== 3) return;

        const year = Number(parts[0]);
        const month = Number(parts[1]) - 1;

        const item = months.find(
            m => m.year === year && m.month === month
        );

        if (!item) return;

        item.total++;

        if (report.status === "reviewed") {
            item.reviewed++;
        }

        if (report.status === "pending") {
            item.pending++;
        }
    });

    window.monthlyReportsChartInstance = new Chart(canvas, {
        type: "line",

        data: {
            labels: months.map(m => m.label),

            datasets: [
                {
                    label: "Total Reports",
                    data: months.map(m => m.total),
                    borderColor: "#397acb",
                    backgroundColor: "rgba(57,122,203,0.12)",
                    fill: true,
                    tension: 0.4,
                    borderWidth: 3
                },
                {
                    label: "Reviewed",
                    data: months.map(m => m.reviewed),
                    borderColor: "#16a36a",
                    backgroundColor: "#16a36a",
                    tension: 0.4,
                    borderWidth: 2
                },
                {
                    label: "Pending",
                    data: months.map(m => m.pending),
                    borderColor: "#ed9b32",
                    backgroundColor: "#ed9b32",
                    tension: 0.4,
                    borderWidth: 2
                }
            ]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            animation: {
                duration: 1200,
                easing: "easeOutQuart"
            },

            interaction: {
                intersect: false,
                mode: "index"
            },

            plugins: {
                legend: {
                    position: "bottom",
                    labels: {
                        usePointStyle: true,
                        padding: 18
                    }
                }
            },

            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        precision: 0
                    }
                }
            }
        }
    });
}


function renderCampusPerformanceChart() {
    const canvas = $("campusPerformanceChart");

    if (!canvas || typeof Chart === "undefined") return;

    if (window.campusPerformanceChartInstance) {
        window.campusPerformanceChartInstance.destroy();
    }

    const campusData = campusesCache.map(campus => {
        const campusReports = reportsCache.filter(
            report => report.campus_id === campus.id
        );

        const completed = campusReports.filter(
            report => report.status === "reviewed"
        ).length;

        const pending = campusReports.filter(
            report => report.status === "pending"
        ).length;

        return {
            name: campus.campus_name,
            completed,
            pending
        };
    });
const wrapper = canvas.closest(".chart-scroll-wrapper");
const chartContainer = canvas.parentElement;

const chartWidth = Math.max(
    campusesCache.length * 150,
    wrapper.clientWidth
);

chartContainer.style.width = chartWidth + "px";
chartContainer.style.minWidth = chartWidth + "px";
chartContainer.style.height = "360px";

canvas.style.width = "100%";
canvas.style.height = "100%";
    window.campusPerformanceChartInstance = new Chart(canvas, {
        type: "bar",
        data: {
            labels: campusData.map(item => item.name),
            datasets: [
                {
                    label: "Reviewed",
                    data: campusData.map(item => item.completed),
                    backgroundColor: "#16a36a",
                    borderRadius: 6,
                    barPercentage: 0.45,
categoryPercentage: 0.65,
                },
                {
                    label: "Pending",
                    data: campusData.map(item => item.pending),
                    backgroundColor: "#ed9b32",
                    borderRadius: 6,
                    barPercentage: 0.45,
    categoryPercentage: 0.65,
                }
            ]
        },
        
options: {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
        intersect: false,
        mode: "index"
    },
    plugins: {
        legend: {
            position: "top",
            labels: {
                usePointStyle: true,
                padding: 18
            }
        }
    },
    scales: {
        x: {
            stacked: false,
            ticks: {
                autoSkip: false,
                maxRotation: 45,
                minRotation: 45,
                font: {
                    size: 10
                }
            },
            grid: {
                display: false
            }
        },
        y: {
            beginAtZero: true,
            ticks: {
                precision: 0
            }
            
        }
    }
}

    });
    
}

// 9. ZONE MANAGEMENT

function renderZones() {
    const addForm = isSuperAdmin()
        ? `
            <div class="card">
                <h2>Add New Zone</h2>
                <form id="zoneForm">
                    <label>Zone Name</label>
                    <input name="zone_name" required
                        placeholder="Enter zone name">

                    <label>Description</label>
                    <textarea name="description"
                        placeholder="Optional description"></textarea>

                    <button type="submit">Create Zone</button>
                </form>
            </div>
        `
        : "";

    const rows = zonesCache.map(zone => `
        <tr>
            <td>${escapeHTML(zone.zone_name)}</td>
            <td>${escapeHTML(zone.description || "—")}</td>
            <td>${zone.is_active ? "Active" : "Inactive"}</td>
        </tr>
    `).join("");

    $("pageContent").innerHTML = `
        <div class="page-heading">
            <h1>Zone Management</h1>
            <p>Manage operational zones</p>
        </div>

        ${addForm}

        <div class="card">
            <h2>Available Zones</h2>
            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>Zone</th>
                            <th>Description</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows || `<tr><td colspan="3">No zones found</td></tr>`}
                    </tbody>
                </table>
            </div>
        </div>
    `;

    $("zoneForm")?.addEventListener("submit", createZone);
}


async function createZone(event) {
    event.preventDefault();

    const form = new FormData(event.target);

    const { error } = await dbClient
        .from("zones")
        .insert({
            zone_name: form.get("zone_name").trim(),
            description: form.get("description").trim()
        });

    if (error) {
        showToast(error.message);
        return;
    }

    showToast("Zone created successfully");

    await loadZones();
    renderZones();
}


// 10. CAMPUS MANAGEMENT

function canEditCampus(campus) {
    if (isSuperAdmin()) return true;
    
    const role = currentProfile?.role;
    
    if (role !== "zonal" && role !== "assistant_zonal") {
        return false;
    }
    
    return zoneAssignmentsCache.some(a =>
        a.zone_id === campus.zone_id &&
        a.user_id === currentUser.id
    );
}
function renderCampuses() {
    const canManage = isSuperAdmin();

    const addForm = canManage
        ? `
            <div class="card">
                <h2>Add New Campus</h2>

                <form id="campusForm">
                    <label>Campus Name</label>
                    <input name="campus_name" required
                        placeholder="Enter campus name">

                    <label>Select Zone</label>
                    <select name="zone_id" required>
                        <option value="">Select Zone</option>
                        ${zonesCache.map(zone => `
                            <option value="${escapeHTML(zone.id)}">
                                ${escapeHTML(zone.zone_name)}
                            </option>
                        `).join("")}
                    </select>

                    <label>Campus Area</label>
                    <textarea name="address"
                        placeholder="Enter campus area"></textarea>

                    <button type="submit">Add Campus</button>
                </form>
            </div>
        `
        : "";

    const rows = campusesCache.map(campus => `
        <tr>
            <td>${escapeHTML(campus.campus_name)}</td>

            <td>${escapeHTML(
                zonesCache.find(z => z.id === campus.zone_id)?.zone_name || "—"
            )}</td>

            <td>${escapeHTML(campus.address || "—")}</td>

            <td>${campus.is_active ? "Active" : "Inactive"}</td>

            ${canEditCampus(campus) ? `
                <td>
                    <button class="btn btn-primary"
                        onclick="editCampusDetails('${campus.id}')">
                        Edit Details
                    </button>
                </td>
            ` : ""}
        </tr>
    `).join("");

    const showActions = campusesCache.some(canEditCampus);

    $("pageContent").innerHTML = `
        <div class="page-heading">
            <h1>Campus Management</h1>
            <p>View and manage campus information</p>
        </div>

        ${addForm}

        <div class="card">
            <h2>Campus Directory</h2>

            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>Campus</th>
                            <th>Zone</th>
                            <th>Campus Area</th>
                            <th>Status</th>
                            ${showActions ? "<th>Action</th>" : ""}
                        </tr>
                    </thead>

                    <tbody>
                        ${rows || `
                            <tr>
                                <td colspan="5">No campuses found</td>
                            </tr>
                        `}
                    </tbody>
                </table>
            </div>
        </div>
    `;

    $("campusForm")?.addEventListener("submit", createCampus);
}



async function editCampusDetails(campusId) {
    const campus = campusesCache.find(c => c.id === campusId);

    if (!campus || !canEditCampus(campus)) {
        showToast("You don't have permission to edit this campus");
        return;
    }

    const isAdmin = isSuperAdmin();

    const existingModal = document.getElementById("campusEditOverlay");
    if (existingModal) existingModal.remove();

    const zoneOptions = zonesCache.map(zone => `
        <option value="${escapeHTML(zone.id)}"
            ${zone.id === campus.zone_id ? "selected" : ""}>
            ${escapeHTML(zone.zone_name)}
        </option>
    `).join("");

    const modal = document.createElement("div");
    modal.id = "campusEditOverlay";
    modal.className = "campus-edit-overlay";

    modal.innerHTML = `
        <div class="campus-edit-modal">

            <div class="campus-edit-header">
                <h2>Edit Campus Details</h2>
                <p>Update campus information</p>
            </div>

            <div class="campus-edit-body">

                <label>Campus Name</label>
                <input id="editCampusName"
                    value="${escapeHTML(campus.campus_name || "")}"
                    placeholder="Enter campus name">

                <label>Campus Area</label>
                <textarea id="editCampusArea"
                    placeholder="Enter campus area">${escapeHTML(campus.address || "")}</textarea>

                ${isAdmin ? `
                    <label>Zone</label>
                    <select id="editCampusZone">
                        ${zoneOptions}
                    </select>
                ` : ""}

                <label>Campus Status</label>
                <select id="editCampusStatus">
                    <option value="true" ${campus.is_active ? "selected" : ""}>Active</option>
                    <option value="false" ${!campus.is_active ? "selected" : ""}>Inactive</option>
                </select>

                <div class="campus-edit-actions">
                    <button type="button"
                        class="campus-edit-cancel"
                        id="cancelCampusEdit">
                        Cancel
                    </button>

                    <button type="button"
                        class="campus-edit-save"
                        id="saveCampusEdit">
                        Save Changes
                    </button>
                </div>

            </div>
        </div>
    `;

    document.body.appendChild(modal);

    document.getElementById("cancelCampusEdit").onclick = () => {
        modal.remove();
    };

    modal.addEventListener("click", (e) => {
        if (e.target === modal) modal.remove();
    });

    document.getElementById("saveCampusEdit").onclick = async () => {
        const newName = document.getElementById("editCampusName").value.trim();
        const newArea = document.getElementById("editCampusArea").value.trim();
        const newStatus = document.getElementById("editCampusStatus").value;

        if (!newName) {
            showToast("Campus name cannot be empty");
            return;
        }

        const updates = {
            campus_name: newName,
            address: newArea || null,
            is_active: newStatus === "true"
        };

        if (isAdmin) {
            updates.zone_id = document.getElementById("editCampusZone").value;
        }

        const saveBtn = document.getElementById("saveCampusEdit");
        saveBtn.disabled = true;
        saveBtn.textContent = "Saving...";

        try {
            const { error } = await dbClient
                .from("campuses")
                .update(updates)
                .eq("id", campusId);

            if (error) throw error;

            modal.remove();

            showToast("Campus details updated successfully");

            await loadApplicationData();
            await goTo("campuses");

        } catch (error) {
            console.error("CAMPUS UPDATE ERROR:", error);

            showToast("Failed to update campus: " + error.message);

            saveBtn.disabled = false;
            saveBtn.textContent = "Save Changes";
        }
    };
}

async function createCampus(event) {
    event.preventDefault();

    const form = new FormData(event.target);

    const { error } = await dbClient
        .from("campuses")
        .insert({
            campus_name: form.get("campus_name").trim(),
            zone_id: form.get("zone_id"),
            address: form.get("address").trim()
        });

    if (error) {
        showToast(error.message);
        return;
    }

    showToast("Campus added successfully");

    await loadCampuses();
    renderCampuses();
}


// 11. STAFF DIRECTORY

function renderStaff() {
    const staff = profilesCache.filter(
        profile => profile.role === "staff"
    );

    const rows = staff.map(person => {
        const campus = campusesCache.find(
            item => item.id === person.campus_id
        );

        const statusBadge = person.is_active
            ? `<span class="staff-status active">Active</span>`
            : `<span class="staff-status inactive">Inactive</span>`;

        const initial = (person.full_name || "U").charAt(0).toUpperCase();

        const avatar = person.avatar_url
            ? `<img src="${escapeHTML(person.avatar_url)}"
                    alt="Staff photo"
                    style="width:38px;height:38px;border-radius:50%;object-fit:cover;">`
            : `<span style="width:38px;height:38px;border-radius:50%;
                    background:#315b43;color:white;display:inline-flex;
                    align-items:center;justify-content:center;font-weight:700;">
                    ${escapeHTML(initial)}
               </span>`;

        const actionButton = isSuperAdmin()
            ? `
                <button class="btn btn-primary"
                    onclick="document.getElementById('staffPhoto-${person.id}').click()">
                    ${person.avatar_url ? "Change Photo" : "Upload Photo"}
                </button>

                <input type="file"
                    id="staffPhoto-${person.id}"
                    accept="image/*"
                    style="display:none"
                    onchange="uploadStaffPhoto(event, '${person.id}')">

                <button class="btn ${person.is_active ? "btn-danger" : "btn-primary"}"
                    onclick="toggleStaffStatus('${person.id}', ${person.is_active})">
                    ${person.is_active ? "Deactivate" : "Activate"}
                </button>
            `
            : "";

        return `
            <tr>
                <td>
                    <div style="display:flex;align-items:center;gap:10px;">
                        ${avatar}
                        <span>${escapeHTML(person.full_name || "—")}</span>
                    </div>
                </td>
                <td>${escapeHTML(person.employee_code || "—")}</td>
                <td>${escapeHTML(person.department || "—")}</td>
                <td>${escapeHTML(campus?.campus_name || "—")}</td>
                <td>${statusBadge}</td>
                <td>${actionButton}</td>
            </tr>
        `;
    }).join("");

    $("pageContent").innerHTML = `
        <div class="page-heading">
            <h1>Staff Directory</h1>
            <p>View and manage staff accounts</p>
        </div>

        <div class="card">
            <h2>Staff Members (${staff.length})</h2>

            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>Staff</th>
                            <th>Employee Code</th>
                            <th>Designation</th>
                            <th>Campus</th>
                            <th>Status</th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows || `<tr><td colspan="6">No staff records found</td></tr>`}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

async function uploadStaffPhoto(event, staffId) {
    if (!isSuperAdmin()) {
        showToast("Only Super Admin can upload photos");
        return;
    }

    const file = event.target.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
        showToast("Please select an image");
        event.target.value = "";
        return;
    }

    if (file.size > 2 * 1024 * 1024) {
        showToast("Photo must be below 2 MB");
        event.target.value = "";
        return;
    }

    const extension = file.name.split(".").pop().toLowerCase();
    const filePath = `${staffId}/${Date.now()}.${extension}`;

    showToast("Uploading photo...");

    try {
        const { error: uploadError } = await dbClient
            .storage
            .from("profile-photos")
            .upload(filePath, file, {
                cacheControl: "3600",
                upsert: false
            });

        if (uploadError) throw uploadError;

        const { data: urlData } = dbClient
            .storage
            .from("profile-photos")
            .getPublicUrl(filePath);

        const photoUrl = urlData.publicUrl;

        const { error: updateError } = await dbClient
            .from("profiles")
            .update({ avatar_url: photoUrl })
            .eq("id", staffId);

        if (updateError) throw updateError;

        const person = profilesCache.find(
            profile => profile.id === staffId
        );

        if (person) {
            person.avatar_url = photoUrl;
        }

        if (currentProfile && currentProfile.id === staffId) {
            currentProfile.avatar_url = photoUrl;
            updateUserInterface();
        }

        showToast("Staff photo updated successfully");
        renderStaff();

    } catch (error) {
        console.error("Photo upload error:", error);
        showToast(error.message || "Photo upload failed");
    }

    event.target.value = "";
}

async function toggleStaffStatus(staffId, currentStatus) {
    const role = currentProfile?.role;

if (!["superadmin", "zonal", "assistant_zonal"].includes(role)) {
    showToast("You don't have permission to manage staff accounts");
    return;
}

    const newStatus = !currentStatus;
    const action = newStatus ? "activate" : "deactivate";

    if (!confirm(`Are you sure you want to ${action} this staff account?`)) {
        return;
    }

    try {
        const { error } = await dbClient
            .from("profiles")
            .update({ is_active: newStatus })
            .eq("id", staffId)
            .eq("role", "staff");

        if (error) throw error;

        showToast(`Staff account ${newStatus ? "activated" : "deactivated"} successfully`);

        await loadApplicationData();
        await goTo("staff");

    } catch (error) {
        console.error("STAFF STATUS ERROR:", error);
        showToast("Unable to update staff status: " + error.message);
    }
}

// 12. REPORT TABLE

function getReportStaffName(report) {
    return profilesCache.find(
        profile => profile.id === report.staff_id
    )?.full_name || "Staff";
}

function getReportCampusName(report) {
    return campusesCache.find(
        campus => campus.id === report.campus_id
    )?.campus_name || "—";
}


function reportsTable(reports, allowReview) {
    if (!reports.length) {
        return `<p style="padding:15px;color:#8290a5;">No reports found.</p>`;
    }

    const rows = reports.map(report => {

        const workStatus = report.work_status || "pending";
        const reviewStatus = report.status || "pending";

        const reviewButton = allowReview && reviewStatus === "pending"
            ? `
                <button type="button"
                    onclick="reviewReport('${report.id}','reviewed')">
                    Review
                </button>
                <button type="button"
                    onclick="reviewReport('${report.id}','returned')">
                    Return
                </button>
            `
            : "";

        return `
            <tr>
                <td>#${escapeHTML(report.report_number)}</td>
                <td>${escapeHTML(getReportStaffName(report))}</td>
                <td>${escapeHTML(getReportCampusName(report))}</td>
                <td>${formatDate(report.report_date)}</td>
                <td>${escapeHTML(report.work_title)}</td>

                <td>
                    <span class="badge">
                        ${escapeHTML(titleCase(workStatus))}
                    </span>
                </td>

                <td>
                    <span class="badge">
                        ${escapeHTML(titleCase(reviewStatus))}
                    </span>
                </td>

                <td>${reviewButton || "—"}</td>
            </tr>
        `;
    }).join("");

    return `
        <div class="table-wrap">
            <table>
                <thead>
                    <tr>
                        <th>Report ID</th>
                        <th>Staff</th>
                        <th>Campus</th>
                        <th>Date</th>
                        <th>Work</th>
                        <th>Work Status</th>
                        <th>Review Status</th>
                        <th>Action</th>
                    </tr>
                </thead>

                <tbody>${rows}</tbody>
            </table>
        </div>
    `;
}

// 13. ALL REPORTS


async function renderReports() {
    $("pageContent").innerHTML = `
        <div class="page-heading">
            <h1>All Reports</h1>
            <p>Select which reports you want to view</p>
        </div>

        <div class="reports-menu-grid">

            <button class="report-menu-card" onclick="openReportSection('daily')">
                <span>📋</span>
                <h3>Daily Work Reports</h3>
                <p>Staff work submissions</p>
            </button>

            <button class="report-menu-card" onclick="openReportSection('attendance')">
                <span>📅</span>
                <h3>Staff Attendance</h3>
                <p>Attendance records and photos</p>
            </button>

            <button class="report-menu-card" onclick="openReportSection('deposit')">
                <span>🧾</span>
                <h3>Deposit Slips</h3>
                <p>Deposit details and images</p>
            </button>

            <button class="report-menu-card" onclick="openReportSection('cash')">
                <span>💰</span>
                <h3>Cash & Closing</h3>
                <p>Cash closing reports</p>
            </button>

            <button class="report-menu-card" onclick="openReportSection('audits')">
                <span>📊</span>
                <h3>Campus Audits</h3>
                <p>Campus audit records</p>
            </button>

            <button class="report-menu-card" onclick="openReportSection('daysheet')">
                <span>📑</span>
                <h3>Daysheet Reports</h3>
                <p>Daysheet image submissions</p>
            </button>

        </div>
    `;
}

async function renderCashClosingRecords() {
    const container = $("cashClosingRecordsContainer");

    if (!container) {
        console.error("Cash Closing container not found");
        return;
    }

    try {
        // 1. FETCH CASH CLOSING REPORTS
        const { data, error } = await dbClient
            .from("cash_closing_reports")
            .select("*")
            .order("report_date", { ascending: false });

        if (error) throw error;

        if (!data || data.length === 0) {
            container.innerHTML =
                "<p>No Cash & Closing Reports submitted yet.</p>";
            return;
        }

        // 2. GET UNIQUE CAMPUS AND STAFF IDS
        const campusIds = [
            ...new Set(data.map(r => r.campus_id).filter(Boolean))
        ];

        const staffIds = [
            ...new Set(data.map(r => r.staff_id).filter(Boolean))
        ];

        // 3. FETCH CAMPUS NAMES
        const { data: campuses, error: campusError } = await dbClient
            .from("campuses")
            .select("id, campus_name")
            .in("id", campusIds);

        if (campusError) throw campusError;

        // 4. FETCH STAFF NAMES
        const { data: staffMembers, error: staffError } = await dbClient
            .from("profiles")
            .select("id, full_name")
            .in("id", staffIds);

        if (staffError) throw staffError;

        // 5. CREATE LOOKUP MAPS
        const campusMap = Object.fromEntries(
            (campuses || []).map(c => [c.id, c.campus_name])
        );

        const staffMap = Object.fromEntries(
            (staffMembers || []).map(s => [s.id, s.full_name])
        );

        // 6. DISPLAY REPORT TABLE
        container.innerHTML = `
            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Date</th>
                            <th>Staff</th>
                            <th>Campus</th>
                            <th>GRN Status</th>
<th>GRN Chart</th>
                            <th>Day Sheet</th>
                            <th>Pocket Closing</th>
                            <th>Cash Payment</th>
                            <th>Card Payment</th>
                            <th>Pocket Balance</th>
                            <th>Expenditure Balance</th>
                            <th>JR's</th>
                            <th>SR's</th>
                        </tr>
                    </thead>

                    <tbody>
                        ${data.map(report => {
                            const staffName =
                                staffMap[report.staff_id] || "Staff";

                            const campusName =
                                campusMap[report.campus_id] || "Campus not found";
                                const grnEntered =
    report.grn_status !== null &&
    report.grn_status !== undefined &&
    report.grn_status !== "";

const grnPercentage = grnEntered
    ? Math.max(0, Math.min(100, Number(report.grn_status)))
    : 0;

const grnChart = grnEntered
    ? `
        <div style="
            width:75px;
            height:75px;
            border-radius:50%;
            background:conic-gradient(
                #16a34a 0% ${grnPercentage}%,
                #e2e8f0 ${grnPercentage}% 100%
            );
            display:flex;
            align-items:center;
            justify-content:center;
            margin:auto;
        ">
            <div style="
                width:52px;
                height:52px;
                border-radius:50%;
                background:white;
                display:flex;
                align-items:center;
                justify-content:center;
                font-size:13px;
                font-weight:bold;
                color:#166534;
            ">
                ${grnPercentage}%
            </div>
        </div>
    `
    : "Not entered";

                            return `
                                <tr>
                                    <td>${escapeHTML(report.report_date || "")}</td>

                                    <td>${escapeHTML(staffName)}</td>

                                    <td>${escapeHTML(campusName)}</td>
<td>
    ${grnEntered ? `${grnPercentage}%` : "Not entered"}
</td>

<td>${grnChart}</td>
                                    <td>
                                        ${report.day_sheet_status === "yes" ? "Yes" : "No"}
                                        ${report.day_sheet_reason
                                            ? `<br><small>${escapeHTML(report.day_sheet_reason)}</small>`
                                            : ""}
                                    </td>

                                    <td>
                                        ${report.pocket_money_closing_status === "yes" ? "Yes" : "No"}
                                        ${report.pocket_money_closing_reason
                                            ? `<br><small>${escapeHTML(report.pocket_money_closing_reason)}</small>`
                                            : ""}
                                    </td>

                                    <td>₹${Number(report.cash_payment || 0).toLocaleString("en-IN")}</td>

                                    <td>₹${Number(report.card_payment || 0).toLocaleString("en-IN")}</td>

                                    <td>₹${Number(report.pocket_money_balance || 0).toLocaleString("en-IN")}</td>

                                    <td>₹${Number(report.expenditure_balance || 0).toLocaleString("en-IN")}</td>

                                    <td>${report.jr_students ?? "-"}</td>

                                    <td>${report.sr_students ?? "-"}</td>
                                </tr>
                            `;
                        }).join("")}
                    </tbody>
                </table>
            </div>
        `;

    } catch (error) {
        console.error("CASH CLOSING REPORT LOAD ERROR:", error);

        container.innerHTML = `
            <p style="color:#dc2626">
                Unable to load Cash & Closing Reports:
                ${escapeHTML(error.message)}
            </p>
        `;
    }
}

async function openReportSection(section) {

    const content = $("pageContent");

    const headings = {
        daily: ["Daily Work Reports", "Staff work submissions"],
        attendance: ["Staff Attendance", "Attendance records"],
        deposit: ["Deposit Slips", "Staff deposit submissions"],
        cash: ["Cash & Closing Reports", "Daily cash closing records"],
        audits: ["Campus Audits", "Campus audit records"],
        daysheet: ["Daysheet Reports", "Daysheet image submissions"]
    };

    if (!headings[section]) return;

    content.innerHTML = `
        <div class="page-heading">
            <button class="secondary-btn" onclick="renderReports()">
                ← Back to All Reports
            </button>
            <h1>${headings[section][0]}</h1>
            <p>${headings[section][1]}</p>
        </div>
        <div id="selectedReportContent">
            <div class="loading-screen">Loading...</div>
        </div>
    `;

    const target = $("selectedReportContent");

    if (section === "daily") {
        target.innerHTML = `
            <div class="card">
                <h2>Excel Reports Download</h2>
                <p>Download all reports or select a date range.</p>

                <div class="export-date-fields">
                    <div>
                        <label>From Date</label>
                        <input type="date" id="exportFromDate">
                    </div>
                    <div>
                        <label>To Date</label>
                        <input type="date" id="exportToDate">
                    </div>
                </div>

                <div class="export-buttons">
                    <button onclick="downloadAllReportsExcel()">
                        Download All Reports
                    </button>
                    <button onclick="downloadDateWiseExcel()">
                        Download Date-wise Excel
                    </button>
                </div>
            </div>

            <div class="card">
                <h2>Daily Work Reports (${reportsCache.length})</h2>
                ${reportsTable(reportsCache, true)}
            </div>
        `;
    }

    else if (section === "attendance") {
        target.innerHTML = `
            <div class="card">
                <h2>Staff Attendance (${attendanceCache.length})</h2>
                <p>Campus arrival time and submitted photos.</p>
                <div id="attendanceRecordsContainer">
                    Loading attendance...
                </div>
            </div>
        `;
        showDataLoader();

try {
    await renderAttendanceSection();
} finally {
    hideDataLoader();
}
    }

    else if (section === "deposit") {
        target.innerHTML = `
            <div class="card">
                <h2>Deposit Slips (${depositCache.length})</h2>
                <p>Staff deposit submissions and amount details.</p>
                <div id="depositRecordsContainer">
                    Loading deposit slips...
                </div>
            </div>
        `;
        showDataLoader();

try {
    await renderDepositSection();
} finally {
    hideDataLoader();
}
    }

    else if (section === "cash") {
        target.innerHTML = `
            <div class="card">
                <h2>Cash & Closing Reports</h2>

                <div class="cash-closing-export-buttons">
                    <button onclick="downloadCashClosingExcel()">
                        Download Excel
                    </button>
                    <button onclick="downloadCashClosingPDF()">
                        Download PDF
                    </button>
                </div>

                <div id="cashClosingRecordsContainer">
                    Loading cash closing reports...
                </div>
            </div>
        `;
        showDataLoader();

try {
    await renderCashClosingRecords();
} finally {
    hideDataLoader();
}
    }

    else if (section === "audits") {
    target.innerHTML = `
        <div class="page-heading">
            <button class="secondary-btn"
                onclick="renderReports()">
                ← Back to All Reports
            </button>
            <h1>Campus Audits</h1>
            <p>Campus audit records</p>
        </div>

        <div id="auditsContent">
            <div class="loading-screen">Loading...</div>
        </div>
    `;
    
    showDataLoader();

try {
    await renderAudits();
} finally {
    hideDataLoader();
}
}
    

 
else if (section === "daysheet") {
    target.innerHTML = `
        <div class="card">
            <h2>Daysheet Reports</h2>
            <p>Submitted daysheet images and staff details.</p>

            <div class="daysheet-export-buttons">
                <button class="btn btn-primary"
                        onclick="downloadDaysheetExcel()">
                    Download Excel
                </button>

                <button class="btn btn-primary"
                        onclick="downloadDaysheetPDF()">
                    Download PDF
                </button>
            </div>

            <div id="daysheetRecordsContainer">
                <div class="loading-screen">Loading daysheets...</div>
            </div>
        </div>
    `;
    
    showDataLoader();

try {
    await renderDaysheetReports();
} finally {
    hideDataLoader();
}
}
}


// 14. REVIEW REPORT

async function reviewReport(reportId, status) {
    if (!isSuperAdmin() && !isZonal()) {
        showToast("You are not allowed to review reports");
        return;
    }

    const remarks = prompt(
        status === "returned"
            ? "Enter reason for returning this report:"
            : "Optional review remarks:"
    );

    if (remarks === null) return;

    const { error } = await dbClient
        .from("reports")
        .update({
            status,
            remarks,
            reviewed_by: currentUser.id,
            reviewed_at: new Date().toISOString()
        })
        .eq("id", reportId);

    if (error) {
        showToast(error.message);
        return;
    }

    showToast("Report status updated");

    await loadReports();

    if (currentPage === "reports") renderReports();
    if (currentPage === "overview") renderOverview();
}


// 15. NEW REPORT FORM

function renderNewReport() {
    if (!currentProfile.campus_id) {
        $("pageContent").innerHTML = `
            <div class="card">
                <h2>Campus not assigned</h2>
                <p>Please contact your administrator.</p>
            </div>
        `;
        return;
    }

    $("pageContent").innerHTML = `
        <div class="page-heading">
            <h1>Submit Daily Report</h1>
            <p>Enter your work details below</p>
        </div>

        <div class="card">
            <form id="reportForm">

                <label>Report Date</label>
                <input type="date" name="report_date"
                    value="${new Date().toISOString().slice(0, 10)}"
                    required>

                <label>Work Title</label>
                <input name="work_title"
                    placeholder="Enter work title" required>

                <label>Work Description</label>
                <textarea name="work_description"
                    rows="5"
                    placeholder="Describe your work"
                    required></textarea>

                <label>Start Time</label>
                <input type="time" name="start_time">

                <label>End Time</label>
                <input type="time" name="end_time">

                <label>Work Status</label>
                <select name="work_status" required>
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                </select>

                <label>Remarks</label>
                <textarea name="remarks"
                    rows="3"
                    placeholder="Optional remarks"></textarea>

                <button type="submit">Submit Report →</button>

            </form>
        </div>
    `;

    $("reportForm").addEventListener("submit", submitReport);
}


// SUBMIT REPORT

async function submitReport(event) {
    event.preventDefault();
    
    const form = new FormData(event.target);
    
    const report = {
        staff_id: currentUser.id,
        campus_id: currentProfile.campus_id,
        report_date: form.get("report_date"),
        work_title: form.get("work_title").trim(),
        work_description: form.get("work_description").trim(),
        start_time: form.get("start_time") || null,
        end_time: form.get("end_time") || null,
        
        // Staff selected work status
        work_status: form.get("work_status"),
        
        // Zonal review status remains separate
        status: "pending",
        
        remarks: form.get("remarks").trim() || null
    };
    
    showDataLoader();
    
    try {
        const { error } = await dbClient
            .from("reports")
            .insert(report);
        
        if (error) {
            showToast(error.message);
            console.error("REPORT SUBMISSION ERROR:", error);
            return;
        }
        
        showToast("Report submitted successfully");
        
        await loadReports();
        await goTo("myreports");
        
    } finally {
        hideDataLoader();
    }
}
// 16. MY REPORTS

async function renderMyReports() {
    const staffId = currentUser?.id;
    
    if (!staffId) {
        $("pageContent").innerHTML = `
            <div class="card">Unable to identify your staff account.</div>
        `;
        return;
    }
    
    // STAFF-ONLY RECORD FILTERING
    const myReports = reportsCache.filter(
        r => r.staff_id === staffId
    );
    
    const myAttendance = attendanceCache.filter(
        r => r.staff_id === staffId
    );
    
    const myDeposits = depositCache.filter(
        r => r.staff_id === staffId
    );
    
    const myCashClosing = cashClosingCache.filter(
        r => r.staff_id === staffId
    );
    
    const myDaysheets = daysheetCache.filter(
        r => r.staff_id === staffId
    );
    
    // CREATE SIGNED IMAGE URL
    async function getImageLink(bucket, path) {
        if (!path) return "—";
        
        try {
            const { data, error } = await dbClient.storage
                .from(bucket)
                .createSignedUrl(path, 3600);
            
            if (error || !data?.signedUrl) return "Unavailable";
            
            return `
                <a href="${escapeHTML(data.signedUrl)}"
                   target="_blank"
                   rel="noopener noreferrer">
                    View Image
                </a>
            `;
        } catch (error) {
            console.error("Image URL error:", error);
            return "Unavailable";
        }
    }
    
    // PREPARE IMAGE LINKS
    const attendanceImages = await Promise.all(
        myAttendance.map(r =>
            getImageLink("staff-attendance", r.photo_path)
        )
    );
    
    const depositImages = await Promise.all(
        myDeposits.map(r =>
            getImageLink("deposit-slips", r.photo_path)
        )
    );
    
    const daysheetImages = await Promise.all(
        myDaysheets.map(r =>
            getImageLink("daysheet-images", r.image_path)
        )
    );
    
    // WORK REPORT ROWS
    const workRows = myReports.map(r => `
        <tr>
            <td>#${escapeHTML(r.report_number ?? "—")}</td>
            <td>${escapeHTML(formatDate(r.report_date))}</td>
            <td>${escapeHTML(r.work_title ?? "—")}</td>
            <td>${escapeHTML(titleCase(r.work_status || "pending"))}</td>
            <td>${escapeHTML(r.remarks || "—")}</td>
        </tr>
    `).join("");
    
    // ATTENDANCE ROWS
    const attendanceRows = myAttendance.map((r, i) => `
        <tr>
            <td>${escapeHTML(formatDate(r.attendance_date))}</td>
            <td>${escapeHTML(r.in_time || "—")}</td>
            <td>${attendanceImages[i]}</td>
        </tr>
    `).join("");
    
    // DEPOSIT ROWS
    const depositRows = myDeposits.map((r, i) => `
        <tr>
            <td>${escapeHTML(formatDate(r.deposit_date || r.submitted_at))}</td>
            <td>₹${Number(r.sri_vasista_amount || 0).toFixed(2)}</td>
            <td>₹${Number(r.varsity_south_amount || 0).toFixed(2)}</td>
            <td>₹${Number(r.rank_guru_amount || 0).toFixed(2)}</td>
            <td>${depositImages[i]}</td>
        </tr>
    `).join("");
    
    // CASH CLOSING ROWS
    const cashRows = myCashClosing.map(r => `
        <tr>
            <td>${escapeHTML(formatDate(r.report_date))}</td>
            <td>${escapeHTML(titleCase(r.day_sheet_status || "—"))}</td>
            <td>${escapeHTML(titleCase(r.pocket_money_closing_status || "—"))}</td>
            <td>₹${Number(r.cash_payment || 0).toFixed(2)}</td>
            <td>₹${Number(r.card_payment || 0).toFixed(2)}</td>
            <td>₹${Number(r.pocket_money_balance || 0).toFixed(2)}</td>
        </tr>
    `).join("");
    
    // DAYSHEET ROWS
    const daysheetRows = myDaysheets.map((r, i) => `
        <tr>
            <td>${escapeHTML(formatDate(r.report_date))}</td>
            <td>${daysheetImages[i]}</td>
        </tr>
    `).join("");
    
    // REUSABLE SECTION
    function reportSection(title, count, headers, rows) {
        return `
            <div class="card" style="margin-bottom:18px;">
                <h2>${title} (${count})</h2>

                <div class="table-wrap">
                    <table>
                        <thead>
                            <tr>${headers.map(h => `<th>${h}</th>`).join("")}</tr>
                        </thead>
                        <tbody>
                            ${rows || `
                                <tr>
                                    <td colspan="${headers.length}">
                                        No records found
                                    </td>
                                </tr>
                            `}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }
    
    $("pageContent").innerHTML = `
        <div class="page-heading">
            <h1>My Reports</h1>
            <p>View all your submitted records in one place.</p>
        </div>

        <div class="card" style="margin-bottom:18px;">
            <h2>My Submissions Overview</h2>
            <div class="dashboard-grid">
                <div class="stat-card">
                    <h3>Work Reports</h3>
                    <p>${myReports.length}</p>
                </div>
                <div class="stat-card">
                    <h3>Attendance</h3>
                    <p>${myAttendance.length}</p>
                </div>
                <div class="stat-card">
                    <h3>Deposit Slips</h3>
                    <p>${myDeposits.length}</p>
                </div>
                <div class="stat-card">
                    <h3>Cash Closing</h3>
                    <p>${myCashClosing.length}</p>
                </div>
                <div class="stat-card">
                    <h3>Daysheets</h3>
                    <p>${myDaysheets.length}</p>
                </div>
            </div>
        </div>

        ${reportSection(
            "Work Reports",
            myReports.length,
            ["Report ID", "Date", "Work Title", "Status", "Remarks"],
            workRows
        )}

        ${reportSection(
            "Staff Attendance",
            myAttendance.length,
            ["Date", "In Time", "Photo"],
            attendanceRows
        )}

        ${reportSection(
            "Deposit Slips",
            myDeposits.length,
            ["Date", "Sri Vasista", "Varsity South", "Rank Guru", "Photo"],
            depositRows
        )}

        ${reportSection(
            "Cash Closing",
            myCashClosing.length,
            ["Date", "Day Sheet", "Pocket Closing", "Cash", "Card", "Pocket Balance"],
            cashRows
        )}

        ${reportSection(
            "Daysheets",
            myDaysheets.length,
            ["Date", "Image"],
            daysheetRows
        )}
    `;
}


// 17. BACKUP & EXPORT

function renderBackup() {
    if (!isSuperAdmin() && !isZonal()) {
        showToast("Access denied");
        return;
    }
    
    $("pageContent").innerHTML = `
        <div class="page-heading">
            <h1>Backup & Export</h1>
            <p>Weekly database and storage backup</p>
        </div>

        <div class="card">
            <h2>Weekly Complete Backup</h2>

            <p style="color:#8290a5;font-size:13px;">
                Download accessible database records and storage files
                together as one ZIP file.
            </p>

            <button type="button" id="completeBackupBtn">
                Download Complete Backup
            </button>

            <p id="backupStatus"
               style="color:#8290a5;font-size:13px;margin-top:12px;">
                Recommended: Take a backup once every week.
            </p>
        </div>

        <div class="card">
            <h2>Export Reports</h2>

            <p style="color:#8290a5;font-size:13px;">
                Download the reports currently accessible to your account.
            </p>

            <button type="button" id="exportCsvBtn">
                Download CSV
            </button>
        </div>
    `;
    
    $("exportCsvBtn").addEventListener(
        "click",
        exportReportsCSV
    );
    
    $("completeBackupBtn").addEventListener(
        "click",
        createCompleteBackup
    );
}

function exportReportsExcel(fromDate = "", toDate = "") {
    
    if (typeof XLSX === "undefined") {
        showToast("Excel library not loaded");
        return;
    }
    
    let reports = [...reportsCache];
    
    // Date range filter
    if (fromDate && toDate && fromDate > toDate) {
        showToast("From date cannot be after To date");
        return;
    }
    
    if (fromDate) {
        reports = reports.filter(
            report => report.report_date >= fromDate
        );
    }
    
    if (toDate) {
        reports = reports.filter(
            report => report.report_date <= toDate
        );
    }
    
    if (!reports.length) {
        showToast("No reports found for selected dates");
        return;
    }
    
    // Date-wise sorting
    reports.sort((a, b) =>
        String(a.report_date).localeCompare(String(b.report_date))
    );
    
    const rows = reports.map(report => {
        
        const staff = profilesCache.find(
            profile => profile.id === report.staff_id
        );
        
        const campus = campusesCache.find(
            item => item.id === report.campus_id
        );
        
        return {
            "Report Number": report.report_number,
            "Report Date": report.report_date || "",
            "Staff Name": staff?.full_name || "Staff",
            "Department": staff?.department || "—",
            "Campus": campus?.campus_name || "—",
            "Work Title": report.work_title || "",
            "Work Description": report.work_description || "",
            "Start Time": report.start_time || "",
            "End Time": report.end_time || "",
            "Work Status": titleCase(
                report.work_status || "pending"
            ),
            "Review Status": titleCase(
                report.status || "pending"
            ),
            "Remarks": report.remarks || ""
        };
    });
    
    // Create Excel worksheet
    const worksheet = XLSX.utils.json_to_sheet(rows);
    
    worksheet["!cols"] = [
        { wch: 15 },
        { wch: 14 },
        { wch: 22 },
        { wch: 18 },
        { wch: 22 },
        { wch: 25 },
        { wch: 40 },
        { wch: 14 },
        { wch: 14 },
        { wch: 16 },
        { wch: 16 },
        { wch: 35 }
    ];
    
    const workbook = XLSX.utils.book_new();
    
    XLSX.utils.book_append_sheet(
        workbook,
        worksheet,
        "Reports"
    );
    
    const fileName = fromDate && toDate ?
        `Zonal-Reports-${fromDate}-to-${toDate}.xlsx` :
        "Zonal-All-Reports.xlsx";
    
    XLSX.writeFile(workbook, fileName);
    
    showToast("Excel download started");
}


// Download all reports
function downloadAllReportsExcel() {
    exportReportsExcel();
}


// Download selected date range
function downloadDateWiseExcel() {
    
    const fromDate = document.getElementById("exportFromDate")?.value;
    const toDate = document.getElementById("exportToDate")?.value;
    
    if (!fromDate || !toDate) {
        showToast("Please select both dates");
        return;
    }
    
    exportReportsExcel(fromDate, toDate);
}

// 18. EVENT LISTENERS

$("loginForm").addEventListener("submit", login);

$("forgotPasswordBtn").addEventListener("click", forgotPassword);

$("logoutBtn").addEventListener("click", logout);

$("menuToggle").addEventListener("click", () => {
    $("sidebar").classList.toggle("open");
});

document.querySelectorAll("[data-page]").forEach(button => {
    button.addEventListener("click", async () => {

        const page = button.dataset.page;

        await goTo(page);

        $("sidebar").classList.remove("open");

    });
});

// 19. RESTORE EXISTING SESSION

async function initializeApp() {
    $("loginScreen").style.display = "flex";
    $("app").style.display = "none";
    
    const { data, error } = await dbClient.auth.getSession();
    
    if (error) {
        console.error(error);
        showToast("Unable to check login session");
        
        document.getElementById("zotSplash")
            ?.classList.add("hide");
        return;
    }
    
    if (data.session?.user) {
        await loadUserProfile(data.session.user);
    }
    
    // Hide splash after session check / app initialization
    document.getElementById("zotSplash")
        ?.classList.add("hide");
}

initializeApp();

async function testSupabaseConnection() {
    try {
        const { data, error } = await dbClient
            .from("zones")
            .select("id")
            .limit(1);
        
        if (error) {
            console.log("SUPABASE ERROR:", error);
        } else {
            console.log("SUPABASE CONNECTED:", data);
        }
    } catch (err) {
        console.log("CONNECTION FAILED:", err);
    }
}




async function submitStaffAttendance(event) {
    event.preventDefault();

    const button = $("attendanceSubmitBtn");
    const file = $("attendancePhoto")?.files?.[0];

    if (!isStaff() || !currentUser?.id || !currentProfile?.campus_id) {
        showToast("Staff profile or campus information unavailable");
        return;
    }

    if (!file) {
        showToast("Please select your attendance photo.");
        return;
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (!allowedTypes.includes(file.type)) {
        showToast("Please select JPG, PNG or WEBP photo.");
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        showToast("Photo must be below 5 MB.");
        return;
    }

    button.disabled = true;
    button.textContent = "Uploading Photo...";

    let photoPath = null;
    let uploadCompleted = false;

    try {
        const dateParts = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }).formatToParts(new Date());

        const dateMap = Object.fromEntries(
            dateParts.map(part => [part.type, part.value])
        );

        const today =
            `${dateMap.year}-${dateMap.month}-${dateMap.day}`;
const { data: existingAttendance, error: checkError } =
    await dbClient
        .from("staff_attendance")
        .select("id")
        .eq("staff_id", currentUser.id)
        .eq("attendance_date", today)
        .maybeSingle();

if (checkError) throw checkError;

if (existingAttendance) {
    throw new Error("Today's attendance already submitted!");
}
        const extension = {
            "image/jpeg": "jpg",
            "image/png": "png",
            "image/webp": "webp"
        }[file.type];

        const fileName = `${crypto.randomUUID()}.${extension}`;

        photoPath = `${currentUser.id}/${today}/${fileName}`;

        const { error: uploadError } = await dbClient.storage
            .from("staff-attendance")
            .upload(photoPath, file, {
                contentType: file.type,
                upsert: false
            });

        if (uploadError) throw uploadError;

        uploadCompleted = true;

        button.textContent = "Saving Attendance...";

        const { data, error: insertError } = await dbClient
            .from("staff_attendance")
            .insert({
                staff_id: currentUser.id,
                campus_id: currentProfile.campus_id,
                photo_path: photoPath
            })
            .select()
            .single();

        if (insertError) throw insertError;

        console.log("ATTENDANCE SAVED:", data);

        showToast("Attendance submitted successfully!");

        await loadApplicationData();
        renderStaffAttendance();

    } catch (error) {
        console.error("ATTENDANCE ERROR:", error);

        if (uploadCompleted && photoPath) {
            await dbClient.storage
                .from("staff-attendance")
                .remove([photoPath]);
        }

        showToast(error.message || "Attendance submission failed");

        button.disabled = false;
        button.textContent = "Submit Attendance";
    }
}


async function renderAttendanceSection() {
    const container = $("attendanceRecordsContainer");

    if (!container) return;

    if (!attendanceCache.length) {
        container.innerHTML = `
            <p class="empty-state">
                No attendance records found.
            </p>
        `;
        return;
    }

    container.innerHTML = "<p>Loading attendance photos...</p>";

    const rows = await Promise.all(
        attendanceCache.map(async (record) => {

            let photoLink = "Photo unavailable";

            if (record.photo_path) {
                try {
                    const { data, error } = await dbClient.storage
                        .from("staff-attendance")
                        .createSignedUrl(record.photo_path, 3600);

                    if (!error && data?.signedUrl) {
                        photoLink = `<a href="${data.signedUrl}"
                            target="_blank" rel="noopener">View Photo</a>`;
                    } else {
                        console.warn("Attendance photo missing:", record.id);
                    }
                } catch (err) {
                    console.error(
                        "Attendance photo unavailable:",
                        record.id,
                        err
                    );
                }
            } else {
                console.warn(
                    "Attendance photo path missing:",
                    record.id
                );
            }

            const time = new Date(record.in_time)
                .toLocaleTimeString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: true
                });

            const date = record.attendance_date || "-";
            const staff = record.staff?.full_name || "Unknown";
            const department = record.staff?.department || "-";
            const campus = record.campus?.campus_name || "-";

            return `
                <tr>
                    <td>${date}</td>
                    <td>${staff}</td>
                    <td>${department}</td>
                    <td>${campus}</td>
                    <td>${time}</td>
                    <td>${photoLink}</td>
                </tr>
            `;
        })
    );

    container.innerHTML = `
        <div class="export-actions">
            <button class="btn btn-primary"
                onclick="exportAttendanceExcel()">
                Download Excel
            </button>

            <button class="btn btn-secondary"
                onclick="exportAttendancePDF()">
                Download PDF
            </button>
        </div>

        <div class="table-wrapper">
            <table>
                <thead>
                    <tr>
                        <th>Date</th>
                        <th>Staff</th>
                        <th>Designation</th>
                        <th>Campus</th>
                        <th>In Time</th>
                        <th>Photo</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows.join("")}
                </tbody>
            </table>
        </div>
    `;
}

function renderDepositSlip() {
    $("pageContent").innerHTML = `
        <div class="card">
            <h2>Submit Deposit Slip</h2>
            <p>Upload deposit slip photo and enter available amounts.</p>

            <form id="depositSlipForm">

                <div class="form-group">
                    <label>Deposit Slip Photo (Optional)</label>
                    <input
                        type="file"
                        id="depositPhoto"
                        accept="image/jpeg,image/png,image/webp"
                    >
                </div>

                <div class="form-group">
                    <label>Sri Vasista Educational Trust Amount</label>
                    <input
                        type="number"
                        id="vasistaAmount"
                        min="0"
                        step="0.01"
                        placeholder="Enter amount"
                    >
                </div>

                <div class="form-group">
                    <label>Varsity South Amount</label>
                    <input
                        type="number"
                        id="varsityAmount"
                        min="0"
                        step="0.01"
                        placeholder="Enter amount"
                    >
                </div>

                <div class="form-group">
                    <label>Rank Guru Amount</label>
                    <input
                        type="number"
                        id="rankGuruAmount"
                        min="0"
                        step="0.01"
                        placeholder="Enter amount"
                    >
                </div>

                <button type="submit" class="btn btn-primary">
                    Submit Deposit
                </button>

            </form>
        </div>
    `;

    $("depositSlipForm").addEventListener(
        "submit",
        submitDepositSlip
    );
}

function renderAudits() {
    const campuses = campusesCache || [];

    $("pageContent").innerHTML = `
        <div class="page-heading">

            <button class="secondary-btn"
                    onclick="renderReports()">
                ← Back to All Reports
            </button>

            <h1>Campus Audit Management</h1>
            <p>Upload and manage campus-wise audit Excel files</p>
        </div>

        <div class="card">
            <h2>Upload New Audit</h2>

            <form id="auditUploadForm">

                <div class="form-group">
                    <label>Select Campus</label>
                    <select id="auditCampus" required>
                        <option value="">Select Campus</option>
                        ${campuses.map(c => `
                            <option value="${c.id}">
                                ${escapeHTML(c.campus_name)}
                            </option>
                        `).join("")}
                    </select>
                </div>

                <div class="form-group">
                    <label>Audit Date</label>
                    <input type="date"
                           id="auditDate"
                           required>
                </div>

                <div class="form-group">
                    <label>Audit Excel File</label>
                    <input type="file"
                           id="auditFile"
                           accept=".xlsx,.xls"
                           required>
                </div>

                <div class="form-group">
                    <label>Remarks (Optional)</label>
                    <textarea id="auditRemarks"
                              placeholder="Enter audit remarks"></textarea>
                </div>

                <button type="submit" class="btn btn-primary">
                    Upload Audit
                </button>

            </form>
        </div>

        <div class="card">
            <h2>Campus Audit History</h2>

            <div class="form-group">
                <label>Filter by Campus</label>

                <select id="auditHistoryCampus"
                        onchange="filterCampusAudits()">
                    <option value="">All Campuses</option>

                    ${campuses.map(c => `
                        <option value="${c.id}">
                            ${escapeHTML(c.campus_name)}
                        </option>
                    `).join("")}
                </select>
            </div>

            <button class="btn btn-primary"
                    onclick="downloadCampusAuditsZip()">
                📦 Download All Audits as ZIP
            </button>

            <div id="auditHistoryContainer">
                <p>Loading audit history...</p>
            </div>
        </div>
    `;

    $("auditUploadForm").addEventListener(
        "submit",
        submitCampusAudit
    );

    loadCampusAudits();
}

function renderAddStaff() {
    const campuses = campusesCache || [];

    $("pageContent").innerHTML = `
        <div class="page-heading">
            <h1>Add New Staff</h1>
            <p>Create a staff account and assign campus details</p>
        </div>

        <div class="card">
            <form id="addStaffForm">

                <div class="form-group">
                    <label>Full Name</label>
                    <input type="text" id="staffFullName"
                        placeholder="Enter full name" required>
                </div>

                <div class="form-group">
                    <label>Email Address</label>
                    <input type="email" id="staffEmail"
                        placeholder="Enter email address" required>
                </div>

                <div class="form-group">
                    <label>Mobile Number</label>
                    <input type="tel" id="staffMobile"
                        placeholder="Enter mobile number"
                        maxlength="10" required>
                </div>

                <div class="form-group">
                    <label>Employee ID</label>
                    <input type="text" id="staffEmployeeId"
                        placeholder="Enter employee ID" required>
                </div>

                <div class="form-group">
                    <label>Designation</label>
                    <input type="text" id="staffDepartment"
                        placeholder="Enter department" required>
                </div>

                <div class="form-group">
                    <label>Assign Campus</label>
                    <select id="staffCampus" required>
                        <option value="">Select Campus</option>
                        ${campuses.map(c => `
                            <option value="${c.id}">
                                ${escapeHTML(c.campus_name)}
                            </option>
                        `).join("")}
                    </select>
                </div>

                <div class="form-group">
                    <label>Temporary Password</label>
                    <input type="password" id="staffPassword"
                        placeholder="Minimum 8 characters"
                        minlength="8" required>
                </div>

                <button type="submit" class="btn btn-primary">
                    Create Staff Account
                </button>

            </form>
        </div>
    `;

    $("addStaffForm").addEventListener(
        "submit",
        submitNewStaff
    );
}




async function renderStaffManagement() {
    $("pageContent").innerHTML = `
        <div class="page-heading">
            <h1>Staff Management</h1>
            <p>Staff directory and account overview</p>
        </div>

        <div class="stats-grid" id="staffStats">
            <div class="stat-card">
                <h3>Loading Staff...</h3>
            </div>
        </div>

        <div class="card">
            <h2>Staff Directory</h2>

            <div class="form-group">
                <input
                    type="search"
                    id="staffSearch"
                    placeholder="Search name, email or Employee ID..."
                >
            </div>

            <div id="staffDirectory">
                <p>Loading staff records...</p>
            </div>
        </div>
    `;

    showDataLoader();

    try {
        await loadProfiles();
    } catch (error) {
        console.error("Staff loading error:", error);
        showToast("Unable to load staff records");
        return;
    } finally {
        hideDataLoader();
    }

    // STAFF, ZONAL AND ASSISTANT ZONAL
    const staffList = profilesCache.filter(profile =>
        ["staff", "zonal", "assistant_zonal"].includes(
            (profile.role || "").toLowerCase().trim()
        )
    );

    const activeCount = staffList.filter(
        profile => profile.is_active === true
    ).length;

    const inactiveCount = staffList.length - activeCount;

    // STAFF STATISTICS
    $("staffStats").innerHTML = `
        <div class="stat-card">
            <h3>Total Members</h3>
            <h1>${staffList.length}</h1>
        </div>

        <div class="stat-card">
            <h3>Active Members</h3>
            <h1>${activeCount}</h1>
        </div>

        <div class="stat-card">
            <h3>Inactive Members</h3>
            <h1>${inactiveCount}</h1>
        </div>
    `;

    function displayStaff(searchText = "") {
        const search = searchText.toLowerCase();

        const filtered = staffList.filter(profile => {
            const campus = campusesCache.find(
                c => c.id === profile.campus_id
            );

            const campusName = campus?.campus_name || "";

            return [
                profile.full_name,
                profile.email,
                profile.employee_id,
                profile.employee_code,
                profile.department,
                campusName
            ].some(value =>
                String(value || "")
                    .toLowerCase()
                    .includes(search)
            );
        });

        if (!filtered.length) {
            $("staffDirectory").innerHTML =
                "<p>No staff records found.</p>";
            return;
        }

        $("staffDirectory").innerHTML = `
            <div class="table-responsive">
                <table class="data-table">

                    <thead>
                        <tr>
                            <th>Staff</th>
                            <th>Employee ID</th>
                            <th>Role</th>
                            <th>Designation</th>
                            <th>Campus</th>
                            <th>Mobile</th>
                            <th>Status</th>
                            ${canManageStaff() ? "<th>Action</th>" : ""}
                        </tr>
                    </thead>

                    <tbody>
                        ${filtered.map(profile => {
                            const campus = campusesCache.find(
                                c => c.id === profile.campus_id
                            );

                            const initial = (
                                profile.full_name || "U"
                            ).charAt(0).toUpperCase();

                            const roleName = {
                                zonal: "Zonal",
                                assistant_zonal: "Assistant Zonal",
                                staff: "Staff"
                            }[profile.role] || profile.role;

                            const avatar = profile.avatar_url
                                ? `
                                    <img
                                        src="${escapeHTML(profile.avatar_url)}"
                                        alt="Profile photo"
                                        style="
                                            width:40px;
                                            height:40px;
                                            min-width:40px;
                                            border-radius:50%;
                                            object-fit:cover;
                                        "
                                    >
                                `
                                : `
                                    <span style="
                                        width:40px;
                                        height:40px;
                                        min-width:40px;
                                        border-radius:50%;
                                        background:#315b43;
                                        color:white;
                                        display:inline-flex;
                                        align-items:center;
                                        justify-content:center;
                                        font-weight:700;
                                    ">
                                        ${escapeHTML(initial)}
                                    </span>
                                `;

                            return `
                                <tr>
                                    <td>
                                        <div style="
                                            display:flex;
                                            align-items:center;
                                            gap:10px;
                                            min-width:150px;
                                        ">
                                            ${avatar}
                                            <span>
                                                ${escapeHTML(profile.full_name || "—")}
                                            </span>
                                        </div>
                                    </td>

                                    <td>
                                        ${escapeHTML(profile.employee_code || "—")}
                                    </td>

                                    <td>
                                        ${escapeHTML(roleName)}
                                    </td>

                                    <td>
                                        ${escapeHTML(profile.department || "—")}
                                    </td>

                                    <td>
                                        ${escapeHTML(campus?.campus_name || "—")}
                                    </td>

                                    <td>
                                        ${escapeHTML(profile.phone || "—")}
                                    </td>

                                    <td>
                                        <span class="status-badge">
                                            ${profile.is_active ? "Active" : "Inactive"}
                                        </span>
                                    </td>

                                    ${canManageStaff() ? `
                                        <td>
                                            <div style="
                                                display:flex;
                                                gap:8px;
                                                flex-wrap:wrap;
                                                min-width:180px;
                                            ">

                                                ${isSuperAdmin() ? `
                                                    <button
                                                        class="btn btn-primary"
                                                        onclick="document.getElementById('staffPhoto-${profile.id}').click()"
                                                    >
                                                        ${profile.avatar_url
                                                            ? "Change Photo"
                                                            : "Upload Photo"}
                                                    </button>

                                                    <input
                                                        type="file"
                                                        id="staffPhoto-${profile.id}"
                                                        accept="image/jpeg,image/png,image/webp"
                                                        style="display:none"
                                                        onchange="uploadStaffPhoto(event, '${profile.id}')"
                                                    >
                                                ` : ""}

                                                <button
                                                    class="btn btn-primary"
                                                    onclick="openStaffEditModal('${profile.id}')"
                                                >
                                                    ✏️ Edit
                                                </button>

                                                <button
                                                    class="btn ${profile.is_active ? "btn-danger" : "btn-primary"}"
                                                    onclick="toggleStaffStatus('${profile.id}', ${profile.is_active})"
                                                >
                                                    ${profile.is_active
                                                        ? "Deactivate"
                                                        : "Activate"}
                                                </button>

                                                ${profile.is_active ? `
                                                    <button
                                                        class="btn btn-primary"
                                                        onclick="openStaffTransferModal('${profile.id}')"
                                                    >
                                                        Transfer
                                                    </button>
                                                ` : ""}

                                            </div>
                                        </td>
                                    ` : ""}
                                </tr>
                            `;
                        }).join("")}
                    </tbody>

                </table>
            </div>
        `;
    }

    displayStaff();

    $("staffSearch").addEventListener("input", event => {
        displayStaff(event.target.value);
    });
}


function canManageStaff() {
    return ["superadmin", "zonal", "assistant_zonal"]
        .includes(currentProfile?.role);
}

async function openStaffTransferModal(staffId) {
    if (!isSuperAdmin()) {
        showToast("Only Super Admin can transfer staff", "error");
        return;
    }
function isZonal() {
    return currentProfile?.role === "zonal";
}

function isAssistantZonal() {
    return currentProfile?.role === "assistant_zonal";
}

function canManageStaff() {
    return (
        isSuperAdmin() ||
        isZonal() ||
        isAssistantZonal()
    );
}

function canReviewReports() {
    return (
        isSuperAdmin() ||
        isZonal() ||
        isAssistantZonal()
    );
}

function canViewTransferHistory() {
    return canManageStaff();
}
    const staff = profilesCache.find(p => p.id === staffId);

    if (!staff) {
        showToast("Staff member not found", "error");
        return;
    }

    const currentCampus = campusesCache.find(
        c => c.id === staff.campus_id
    );

    const activeCampuses = campusesCache.filter(
        c => c.is_active === true && c.id !== staff.campus_id
    );

    if (!currentCampus) {
        showToast("Current campus not found", "error");
        return;
    }

    if (!activeCampuses.length) {
        showToast("No other active campuses available", "error");
        return;
    }

    const today = new Date();
    const todayString = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, "0"),
        String(today.getDate()).padStart(2, "0")
    ].join("-");

    document.getElementById("staffTransferModal")?.remove();

    const modal = document.createElement("div");
    modal.id = "staffTransferModal";
    modal.className = "campus-edit-overlay";

    modal.innerHTML = `
        <div class="campus-edit-modal">
            <div class="campus-edit-header">
                <div>
                    <h2>Transfer Staff</h2>
                    <p>Change staff campus assignment</p>
                </div>
                <button type="button" class="btn"
                    onclick="document.getElementById('staffTransferModal').remove()">
                    ✕
                </button>
            </div>

            <div class="campus-edit-body">

                <div class="form-group">
                    <label>Staff Name</label>
                    <input type="text"
                        value="${escapeHTML(staff.full_name)}"
                        readonly>
                </div>

                <div class="form-group">
                    <label>Employee ID</label>
                    <input type="text"
                        value="${escapeHTML(staff.employee_id || "N/A")}"
                        readonly>
                </div>

                <div class="form-group">
                    <label>Current Campus</label>
                    <input type="text"
                        value="${escapeHTML(currentCampus.campus_name)}"
                        readonly>
                </div>

                <div class="form-group">
                    <label>Transfer To</label>
                    <select id="transferDestination" required>
                        <option value="">Select New Campus</option>
                        ${activeCampuses.map(campus => `
                            <option value="${campus.id}">
                                ${escapeHTML(campus.campus_name)}
                            </option>
                        `).join("")}
                    </select>
                </div>

                <div class="form-group">
                    <label>Effective Date</label>
                    <input type="date"
                        id="transferEffectiveDate"
                        value="${todayString}"
                        min="${todayString}"
                        max="${todayString}"
                        required>
                </div>

                <div class="form-group">
                    <label>Transfer Reason</label>
                    <textarea id="transferReason"
                        placeholder="Enter reason for transfer (optional)"
                        rows="3"></textarea>
                </div>

                <div class="campus-edit-actions">
                    <button type="button" class="btn btn-secondary"
                        onclick="document.getElementById('staffTransferModal').remove()">
                        Cancel
                    </button>

                    <button type="button" class="btn btn-primary"
                        id="confirmStaffTransfer"
                        onclick="confirmStaffTransfer('${staff.id}')">
                        Confirm Transfer
                    </button>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
}


async function confirmStaffTransfer(staffId) {
    const role = currentProfile?.role;

    if (!["superadmin", "zonal", "assistant_zonal"].includes(role)) {
        showToast("You don't have permission to transfer staff", "error");
        return;
    }

    const staff = profilesCache.find(p => p.id === staffId);
    const destinationId = document.getElementById("transferDestination")?.value;
    const effectiveDate = document.getElementById("transferEffectiveDate")?.value;
    const reason = document.getElementById("transferReason")?.value.trim();

    if (!staff || staff.role !== "staff" || !destinationId || !effectiveDate) {
        showToast("Please complete all required fields", "error");
        return;
    }

    if (destinationId === staff.campus_id) {
        showToast("Choose a different campus", "error");
        return;
    }

    const destination = campusesCache.find(c => c.id === destinationId);

    if (!destination || !destination.is_active) {
        showToast("Invalid destination campus", "error");
        return;
    }

    const btn = document.getElementById("confirmStaffTransfer");

    if (btn) {
        btn.disabled = true;
        btn.textContent = "Processing...";
    }

    try {
        const { data, error } = await dbClient.rpc(
            "transfer_staff_campus",
            {
                p_staff_id: staffId,
                p_to_campus_id: destinationId,
                p_effective_date: effectiveDate,
                p_reason: reason || null
            }
        );

        if (error) throw error;

        document.getElementById("staffTransferModal")?.remove();

        showToast(
            `${staff.full_name} transferred to ${destination.campus_name} successfully!`,
            "success"
        );

        await loadApplicationData();
        await renderStaffManagement();

    } catch (error) {
        console.error("STAFF TRANSFER ERROR:", error);

        showToast(
            error.message || "Transfer failed. Please try again.",
            "error"
        );

        if (btn) {
            btn.disabled = false;
            btn.textContent = "Confirm Transfer";
        }
    }
}


async function renderTransferHistory() {
    $("pageContent").innerHTML = `
        <div class="page-heading">
            <h1>Staff Transfer History</h1>
            <p>Track staff campus movements and transfer records</p>
        </div>

        <div class="card">
            <div id="transferHistoryContent">
                <p>Loading transfer records...</p>
            </div>
        </div>
    `;
    
   if (!canViewTransferHistory()) {
    $("transferHistoryContent").innerHTML =
        "<p>You don't have permission to view transfer history.</p>";
    return;
}
    
    
    
    try {
    showDataLoader();
        const { data, error } = await dbClient
            .from("staff_transfers")
            .select("*")
            .order("created_at", { ascending: false });
        
        if (error) throw error;
        
        if (!data || data.length === 0) {
            $("transferHistoryContent").innerHTML = `
                <div style="text-align:center;padding:35px 15px;">
                    <h3>No Transfers Yet</h3>
                    <p>Staff transfer records will appear here.</p>
                </div>
            `;
            return;
        }
        
        const getCampusName = id =>
            campusesCache.find(c => c.id === id)?.campus_name || "Unknown Campus";
        
        const getStaffName = id =>
            profilesCache.find(p => p.id === id)?.full_name || "Unknown Staff";
        
        const getAdminName = id =>
            profilesCache.find(p => p.id === id)?.full_name || "Unknown Admin";
        
        $("transferHistoryContent").innerHTML = `
            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Staff</th>
                            <th>From Campus</th>
                            <th>To Campus</th>
                            <th>Effective Date</th>
                            <th>Reason</th>
                            <th>Transferred By</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${data.map(t => `
                            <tr>
                                <td>${escapeHTML(getStaffName(t.staff_id))}</td>
                                <td>${escapeHTML(getCampusName(t.from_campus_id))}</td>
                                <td>${escapeHTML(getCampusName(t.to_campus_id))}</td>
                                <td>${escapeHTML(t.effective_date || "—")}</td>
                                <td>${escapeHTML(t.reason || "—")}</td>
                                <td>${escapeHTML(getAdminName(t.transferred_by))}</td>
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            </div>
        `;
        
    } catch (error) {
        console.error("TRANSFER HISTORY ERROR:", error);
        
        $("transferHistoryContent").innerHTML = `
            <p style="color:#dc2626">
                Unable to load transfer history:
                ${escapeHTML(error.message || "Unknown error")}
            </p>
        `;
    } finally {
        hideDataLoader();
    }
}

async function submitNewStaff(event) {
    event.preventDefault();

    const staff = {
        full_name: $("staffFullName").value.trim(),
        email: $("staffEmail").value.trim(),
        mobile: $("staffMobile").value.trim(),
        employee_id: $("staffEmployeeId").value.trim(),
        department: $("staffDepartment").value.trim(),
        campus_id: $("staffCampus").value,
        password: $("staffPassword").value
    };

    if (!/^[6-9]\d{9}$/.test(staff.mobile)) {
        showToast("Enter a valid 10-digit mobile number", "error");
        return;
    }

    if (staff.password.length < 8) {
        showToast("Password must contain at least 8 characters", "error");
        return;
    }

    const button = event.submitter;
    button.disabled = true;
    button.textContent = "Creating Account...";

    try {
        const { data: sessionData } =
            await dbClient.auth.getSession();

        if (!sessionData.session) {
            throw new Error("Please login again. Session not found.");
        }

        console.log("Staff function request started");

        const { data, error } =
            await dbClient.functions.invoke("create-staff", {
                body: staff
            });

        if (error) {
            console.error("Function error:", error);
            console.error("Error context:", error.context);

            let details = error.message;

            if (error.context) {
                try {
                    const response = await error.context.json();
                    console.error("Server response:", response);
                    details = response.error || details;
                } catch (e) {
                    console.error("Could not read server response");
                }
            }

            throw new Error(details);
        }

        console.log("Function response:", data);

        if (!data?.success) {
            throw new Error(data?.error || "Staff creation failed");
        }

        showToast("Staff account created successfully!", "success");
        $("addStaffForm").reset();

    } catch (error) {
        console.error("Staff creation error:", error);
        showToast(error.message || "Unable to create staff account", "error");

    } finally {
        button.disabled = false;
        button.textContent = "Create Staff Account";
    }
}

async function submitCampusAudit(event) {
    event.preventDefault();

    const form = $("auditUploadForm");
    const button = form.querySelector('button[type="submit"]');

    const campusId = $("auditCampus").value;
    const auditDate = $("auditDate").value;
    const file = $("auditFile").files[0];
    const remarks = $("auditRemarks").value.trim();

    let uploadedPath = null;

    try {
        const role = currentProfile?.role;

        if (!["superadmin", "zonal", "assistant_zonal"].includes(role)) {
            showToast("You don't have permission");
            return;
        }

        if (!currentUser || !campusId || !auditDate || !file) {
            showToast("Please fill all required fields");
            return;
        }

        const extension = file.name.split(".").pop().toLowerCase();

        if (!["xlsx", "xls"].includes(extension)) {
            showToast("Only XLSX and XLS files are allowed");
            return;
        }

        if (file.size > 10 * 1024 * 1024) {
            showToast("File size must be below 10 MB");
            return;
        }

        button.disabled = true;
        button.textContent = "Uploading...";

        const safeFileName =
            `${crypto.randomUUID()}.${extension}`;

        const filePath =
            `${campusId}/${auditDate}/${safeFileName}`;

        // Upload Excel to private Storage
        const { data: uploadData, error: uploadError } =
            await dbClient.storage
                .from("campus-audits")
                .upload(filePath, file);

        if (uploadError) throw uploadError;

        uploadedPath = uploadData.path;

        // Save audit details in database
        const { error: insertError } = await dbClient
            .from("campus_audits")
            .insert({
                campus_id: campusId,
                audit_date: auditDate,
                file_name: file.name,
                file_path: uploadedPath,
                remarks: remarks || null,
                uploaded_by: currentUser.id
            });

        if (insertError) throw insertError;

        showToast("Audit Excel uploaded successfully!");

        form.reset();

        await loadCampusAudits();

    } catch (error) {
        console.error("Campus Audit Upload:", error);

        if (uploadedPath) {
            await dbClient.storage
                .from("campus-audits")
                .remove([uploadedPath]);
        }

        showToast(error.message || "Audit upload failed");

    } finally {
        button.disabled = false;
        button.textContent = "Upload Audit";
    }
}
let campusAuditsCache = [];

async function loadCampusAudits() {
    const container = $("auditHistoryContainer");

    const { data, error } = await dbClient
        .from("campus_audits")
        .select(`
            *,
            campus:campuses!campus_audits_campus_id_fkey(
                campus_name
            ),
            uploader:profiles!campus_audits_uploaded_by_fkey(
                full_name
            )
        `)
        .order("audit_date", { ascending: false });

    if (error) {
        console.error("Audit history error:", error);
        campusAuditsCache = [];

        if (container) {
            container.innerHTML =
                `<p>Unable to load audit history.</p>`;
        }
        return;
    }

    campusAuditsCache = data || [];

    renderCampusAuditHistory();
}
async function submitDepositSlip(event) {
    event.preventDefault();

    const button = document.querySelector(
        '#depositSlipForm button[type="submit"]'
    );

    const photo = $("depositPhoto").files[0];

    const vasista = $("vasistaAmount").value.trim();
    const varsity = $("varsityAmount").value.trim();
    const rankGuru = $("rankGuruAmount").value.trim();

    let uploadedPath = null;

    try {
        if (!currentUser || !currentProfile?.campus_id) {
            showToast("Staff profile or campus details missing");
            return;
        }

        const amounts = [vasista, varsity, rankGuru];

        if (amounts.some(v => v !== "" && (!Number.isFinite(Number(v)) || Number(v) < 0))) {
            showToast("Please enter valid amounts");
            return;
        }

        if (photo) {
            const allowedTypes = [
                "image/jpeg",
                "image/png",
                "image/webp"
            ];

            if (!allowedTypes.includes(photo.type)) {
                showToast("Please select JPG, PNG or WEBP image");
                return;
            }

            if (photo.size > 5 * 1024 * 1024) {
                showToast("Photo must be below 5 MB");
                return;
            }
        }

        button.disabled = true;
        button.textContent = "Submitting...";

        // Optional photo upload
        if (photo) {
            const today = new Date().toLocaleDateString(
                "en-CA",
                { timeZone: "Asia/Kolkata" }
            );

            const filePath =
                `${currentUser.id}/${today}/${crypto.randomUUID()}.${photo.name.split(".").pop()}`;

            const { data: uploadData, error: uploadError } =
                await dbClient.storage
                    .from("deposit-slips")
                    .upload(filePath, photo);

            if (uploadError) throw uploadError;

            uploadedPath = uploadData.path;
        }

        // Save deposit details
        const { error } = await dbClient
            .from("deposit_slips")
            .insert({
                staff_id: currentUser.id,
                campus_id: currentProfile.campus_id,
                photo_path: uploadedPath,
                sri_vasista_amount: vasista === "" ? null : Number(vasista),
                varsity_south_amount: varsity === "" ? null : Number(varsity),
                rank_guru_amount: rankGuru === "" ? null : Number(rankGuru)
            });

        if (error) throw error;

        showToast("Deposit slip submitted successfully!");

        $("depositSlipForm").reset();

    } catch (error) {
        console.error("Deposit submission error:", error);

        // Remove uploaded photo if database save failed
        if (uploadedPath) {
            await dbClient.storage
                .from("deposit-slips")
                .remove([uploadedPath]);
        }

        showToast(error.message || "Deposit submission failed");

    } finally {
        button.disabled = false;
        button.textContent = "Submit Deposit";
    }
}
async function loadDepositSlips() {
    const role = currentProfile?.role;
    
    if (!["superadmin", "zonal", "assistant_zonal", "staff"].includes(role)) {
        depositCache = [];
        return;
    }
    
    let query = dbClient
        .from("deposit_slips")
        .select(`
            *,
            staff:profiles!deposit_slips_staff_id_fkey(
                full_name,
                department
            ),
            campus:campuses!deposit_slips_campus_id_fkey(
                campus_name
            )
        `);
    
    // Staff can see only their own deposits
    if (role === "staff") {
        if (!currentUser?.id) {
            depositCache = [];
            return;
        }
        
        query = query.eq("staff_id", currentUser.id);
    }
    
    const { data, error } = await query
        .order("submitted_at", { ascending: false });
    
    if (error) {
        console.error("Deposit loading error:", error);
        depositCache = [];
        return;
    }
    
    depositCache = data || [];
}
/* =====================================
   SUPABASE REALTIME - LIVE DATA UPDATES
===================================== */

let liveDataChannel = null;

function startLiveDataUpdates() {

    // Prevent duplicate subscriptions
    if (liveDataChannel) {
        dbClient.removeChannel(liveDataChannel);
        liveDataChannel = null;
    }

    liveDataChannel = dbClient
        .channel("zonal-live-data")

        // REPORTS
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "reports"
            },
            async (payload) => {
                console.log("Live report update:", payload.eventType);

                await loadReports();

                if (currentPage === "overview") {
                    renderOverview();
                }

                if (currentPage === "reports") {
                    renderReports();
                }

                if (currentPage === "myreports") {
                    renderMyReports();
                }
            }
        )

        // STAFF ATTENDANCE
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "staff_attendance"
            },
            async (payload) => {
                console.log("Live attendance update:", payload.eventType);

                await loadAttendance();

                if (currentPage === "reports") {
                    renderReports();
                }
            }
        )

        // DEPOSIT SLIPS
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "deposit_slips"
            },
            async (payload) => {
                console.log("Live deposit update:", payload.eventType);

                await loadDepositSlips();

                if (currentPage === "reports") {
                    renderReports();
                }
            }
        )

      .subscribe((status, err) => {
    console.log("Realtime connection:", status);

    if (err) {
        console.error("Realtime detailed error:", err);
    }
});
}

async function renderDepositSection() {
    const container = $("depositRecordsContainer");
    if (!container) return;

    if (!depositCache.length) {
        container.innerHTML = `
            <p class="empty-state">No deposit slips submitted yet.</p>
        `;
        return;
    }

    container.innerHTML = `
    <div class="export-actions">
        <button class="btn btn-primary" onclick="exportDepositExcel()">
            Download Excel
        </button>

        <button class="btn btn-secondary" onclick="exportDepositPDF()">
            Download PDF
        </button>
    </div>

    <div class="table-wrapper">
        <table>
            <thead>
                <tr>
                    <th>Date</th>
                    <th>Staff</th>
                    <th>Designation </th>
                    <th>Campus</th>
                    <th>Vasista Trust</th>
                    <th>Varsity South</th>
                    <th>Rank Guru</th>
                    <th>Submitted Time</th>
                    <th>Photo</th>
                </tr>
            </thead>
            <tbody>
                    ${depositCache.map(item => `
                        <tr>
                            <td>${escapeHTML(item.deposit_date || "-")}</td>
                            <td>${escapeHTML(item.staff?.full_name || "-")}</td>
                            <td>${escapeHTML(item.staff?.department || "-")}</td>
                            <td>${escapeHTML(item.campus?.campus_name || "-")}</td>
                            <td>₹${Number(item.sri_vasista_amount || 0).toLocaleString("en-IN")}</td>
                            <td>₹${Number(item.varsity_south_amount || 0).toLocaleString("en-IN")}</td>
                            <td>₹${Number(item.rank_guru_amount || 0).toLocaleString("en-IN")}</td>
                            <td>${item.submitted_at ? new Date(item.submitted_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "-"}</td>
                            <td>
                                <span id="deposit-photo-${item.id}">
                                    ${item.photo_path ? "Loading photo..." : "No photo"}
                                </span>
                            </td>
                        </tr>
                    `).join("")}
                </tbody>
            </table>
        </div>
    `;

    for (const item of depositCache) {
        if (!item.photo_path) continue;

        const { data, error } = await dbClient.storage
    .from("deposit-slips")
    .createSignedUrl(item.photo_path, 3600);

if (error) {
    console.error("Deposit signed URL error:", {
        id: item.id,
        path: item.photo_path,
        error: error
    });
}

        const photoElement = $(`deposit-photo-${item.id}`);

        if (photoElement) {
            photoElement.innerHTML = error
                ? "Photo unavailable"
                : `<a href="${data.signedUrl}" target="_blank" rel="noopener">View Photo</a>`;
        }
    }
}
function renderCampusAuditHistory(records = campusAuditsCache) {
    const container = $("auditHistoryContainer");
    if (!container) return;

    if (!records.length) {
        container.innerHTML = `
            <p>No audit files uploaded yet.</p>
        `;
        return;
    }

    container.innerHTML = `
        <div class="table-wrapper">
            <table>
                <thead>
                    <tr>
                        <th>Audit Date</th>
                        <th>Campus</th>
                        <th>File Name</th>
                        <th>Uploaded By</th>
                        <th>Remarks</th>
                        <th>Download</th>
                    </tr>
                </thead>
                <tbody>
                    ${records.map(audit => `
                        <tr>
                            <td>${escapeHTML(audit.audit_date)}</td>
                            <td>${escapeHTML(audit.campus?.campus_name || "-")}</td>
                            <td>${escapeHTML(audit.file_name)}</td>
                            <td>${escapeHTML(audit.uploader?.full_name || "-")}</td>
                            <td>${escapeHTML(audit.remarks || "-")}</td>
                            <td>
                                <button
                                    type="button"
                                    onclick="downloadCampusAudit('${audit.id}')">
                                    Download
                                </button>
                            </td>
                        </tr>
                    `).join("")}
                </tbody>
            </table>
        </div>
    `;
}
function filterCampusAudits() {
    const campusId = $("auditHistoryCampus").value;

    const filtered = campusId
        ? campusAuditsCache.filter(
            audit => audit.campus_id === campusId
        )
        : campusAuditsCache;

    renderCampusAuditHistory(filtered);
}

async function downloadCampusAudit(auditId) {
    const audit = campusAuditsCache.find(
        item => item.id === auditId
    );

    if (!audit) {
        showToast("Audit record not found", "error");
        return;
    }

    try {
        const { data, error } = await dbClient.storage
            .from("campus-audits")
            .createSignedUrl(audit.file_path, 300);

        if (error) throw error;

        const response = await fetch(data.signedUrl);

        if (!response.ok) {
            throw new Error("Unable to fetch Excel file");
        }

        const blob = await response.blob();
        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");
        link.href = url;
        link.download = audit.file_name || "Campus_Audit.xlsx";

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 2000);

        showToast("Excel file downloaded", "success");

    } catch (error) {
        console.error("Individual audit download error:", error);
        showToast("Download failed: " + error.message, "error");
    }
}


async function downloadCampusAuditsZip() {
    const campusId = $("auditHistoryCampus").value;

    // Selected campus OR all campuses
    const records = campusId
        ? campusAuditsCache.filter(a => a.campus_id === campusId)
        : campusAuditsCache;

    if (!records.length) {
        showToast("No audit files found", "error");
        return;
    }

    const zip = new JSZip();

    try {
        showToast("Preparing audit ZIP...", "success");

        for (const audit of records) {
            const { data, error } = await dbClient.storage
                .from("campus-audits")
                .createSignedUrl(audit.file_path, 300);

            if (error) throw error;

            const response = await fetch(data.signedUrl);

            if (!response.ok) {
                throw new Error("Download failed: " + audit.file_name);
            }

            const blob = await response.blob();

            const campusName = audit.campus?.campus_name || "Campus";
            const folderName = campusName.replace(/[\/\\:*?"<>|]/g, "_");

            zip.folder(folderName)
               .folder(audit.audit_date)
               .file(audit.file_name, blob);
        }

        const zipBlob = await zip.generateAsync({
            type: "blob"
        });

        const url = URL.createObjectURL(zipBlob);
        const link = document.createElement("a");

        link.href = url;
        link.download = campusId
            ? "Campus_Audit_History.zip"
            : "All_Campuses_Audit_History.zip";

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);

        showToast("Audit ZIP downloaded successfully!", "success");

    } catch (error) {
        console.error("Audit ZIP error:", error);
        showToast("ZIP download failed: " + error.message, "error");
    }
}

function exportDepositExcel() {
    if (!depositCache.length) {
        alert("No deposit records available.");
        return;
    }

    const data = depositCache.map(item => ({
        "Date": item.deposit_date || "-",
        "Staff": item.staff?.full_name || "-",
        "Department": item.staff?.department || "-",
        "Campus": item.campus?.campus_name || "-",
        "Vasista Trust": Number(item.sri_vasista_amount || 0),
        "Varsity South": Number(item.varsity_south_amount || 0),
        "Rank Guru": Number(item.rank_guru_amount || 0),
        "Submitted Time": item.submitted_at
            ? new Date(item.submitted_at).toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata"
            })
            : "-"
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
const workbook = XLSX.utils.book_new();

XLSX.utils.book_append_sheet(workbook, worksheet, "Deposit Slips");

downloadExcelFile(workbook, "Deposit_Slips.xlsx");
}


function exportDepositPDF() {
    if (!depositCache.length) {
        alert("No deposit records available.");
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF("l", "mm", "a4");

    doc.setFontSize(16);
    doc.text("Deposit Slips Report", 14, 15);

    const rows = depositCache.map(item => [
        item.deposit_date || "-",
        item.staff?.full_name || "-",
        item.staff?.department || "-",
        item.campus?.campus_name || "-",
        Number(item.sri_vasista_amount || 0).toLocaleString("en-IN"),
        Number(item.varsity_south_amount || 0).toLocaleString("en-IN"),
        Number(item.rank_guru_amount || 0).toLocaleString("en-IN"),
        item.submitted_at
            ? new Date(item.submitted_at).toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata"
            })
            : "-"
    ]);

    doc.autoTable({
        startY: 23,
        head: [[
            "Date", "Staff", "Department", "Campus",
            "Vasista Trust", "Varsity South", "Rank Guru",
            "Submitted Time"
        ]],
        body: rows,
        styles: {
            fontSize: 7,
            cellPadding: 2
        },
        headStyles: {
            fillColor: [12, 42, 80]
        }
    });

    doc.save("Deposit_Slips.pdf");
}

function exportAttendanceExcel() {
    if (!attendanceCache.length) {
        alert("No attendance records available.");
        return;
    }

    const data = attendanceCache.map(record => ({
        "Date": record.attendance_date || "-",
        "Staff": record.staff?.full_name || "Unknown",
        "Department": record.staff?.department || "-",
        "Campus": record.campus?.campus_name || "-",
        "In Time": record.in_time
            ? new Date(record.in_time).toLocaleTimeString("en-IN", {
                timeZone: "Asia/Kolkata",
                hour: "2-digit",
                minute: "2-digit",
                hour12: true
            })
            : "-"
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
const workbook = XLSX.utils.book_new();

XLSX.utils.book_append_sheet(workbook, worksheet, "Attendance");

downloadExcelFile(workbook, "Staff_Attendance.xlsx");
}


function exportAttendancePDF() {
    if (!attendanceCache.length) {
        alert("No attendance records available.");
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF("l", "mm", "a4");

    doc.setFontSize(16);
    doc.text("Staff Attendance Report", 14, 15);

    const rows = attendanceCache.map(record => [
        record.attendance_date || "-",
        record.staff?.full_name || "Unknown",
        record.staff?.department || "-",
        record.campus?.campus_name || "-",
        record.in_time
            ? new Date(record.in_time).toLocaleTimeString("en-IN", {
                timeZone: "Asia/Kolkata",
                hour: "2-digit",
                minute: "2-digit",
                hour12: true
            })
            : "-"
    ]);

    doc.autoTable({
        startY: 23,
        head: [[
            "Date", "Staff", "Department", "Campus", "In Time"
        ]],
        body: rows,
        styles: {
            fontSize: 8,
            cellPadding: 3
        },
        headStyles: {
            fillColor: [12, 42, 80]
        }
    });

    doc.save("Staff_Attendance.pdf");
}
function downloadExcelFile(workbook, fileName) {
    try {
        if (typeof XLSX === "undefined") {
            throw new Error("Excel library not loaded.");
        }

        const excelData = XLSX.write(workbook, {
            bookType: "xlsx",
            type: "array"
        });

        const blob = new Blob(
            [excelData],
            {
                type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = fileName;

        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        setTimeout(() => URL.revokeObjectURL(url), 2000);

    } catch (error) {
        console.error("Excel Download Error:", error);
        alert("Download failed: " + error.message);
    }
}

async function exportReportsCSV() {
    try {
        const { data, error } = await dbClient
            .from("reports")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) throw error;

        if (!data || data.length === 0) {
            showToast("No reports available to export", "error");
            return;
        }

        const headers = Object.keys(data[0]);

        const csvRows = [
            headers.join(","),
            ...data.map(row =>
                headers.map(key => {
                    const value = row[key] ?? "";
                    return `"${String(value).replace(/"/g, '""')}"`;
                }).join(",")
            )
        ];

        const blob = new Blob(
            ["\uFEFF" + csvRows.join("\n")],
            { type: "text/csv;charset=utf-8;" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "Staff_Reports.csv";

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);

        showToast("Reports exported successfully", "success");

    } catch (error) {
        console.error("Reports CSV export error:", error);
        showToast("Export failed: " + error.message, "error");
    }
}
// =====================================
// WEEKLY COMPLETE BACKUP SYSTEM
// =====================================


async function createCompleteBackup() {
    const button = document.getElementById("completeBackupBtn");
    const status = document.getElementById("backupStatus");

    if (!button || !status) return;

    if (typeof JSZip === "undefined") {
        showToast("JSZip library not loaded", "error");
        return;
    }

    button.disabled = true;
    button.textContent = "Creating Backup...";

    const zip = new JSZip();
    const backupDate = new Date();
    const dateLabel = backupDate.toISOString().replace(/[:.]/g, "-");
    const errors = [];

    const summary = {
        backup_date: backupDate.toISOString(),
        tables: {},
        storage: {},
        warnings: errors
    };

    // Verified project table names
    const tables = [
        "zones",
        "campuses",
        "profiles",
        "zone_memberships",
        "reports",
        "audit_logs",
        "staff_attendance",
        "deposit_slips",
        "campus_audits",
        "staff_transfers"
    ];

    const buckets = [
        "staff-attendance",
        "deposit-slips",
        "campus-audits"
    ];

    const excelBackupData = {};

    try {
        // =================================
        // 1. DATABASE BACKUP
        // =================================

        const databaseFolder = zip.folder("Database");

        for (const table of tables) {
            status.textContent = "Backing up: " + table;

            let allRows = [];
            let offset = 0;
            const batchSize = 500;

            try {
                while (true) {
                    const { data, error } = await dbClient
                        .from(table)
                        .select("*")
                        .range(offset, offset + batchSize - 1);

                    if (error) throw error;

                    const rows = data || [];
                    allRows.push(...rows);

                    if (rows.length < batchSize) break;

                    offset += batchSize;
                }

                // Save JSON
                databaseFolder.file(
                    table + ".json",
                    JSON.stringify(allRows, null, 2)
                );

                excelBackupData[table] = allRows;

                summary.tables[table] = {
                    records: allRows.length,
                    status: "success"
                };

            } catch (error) {
                console.error("Backup table error:", table, error);

                summary.tables[table] = {
                    records: allRows.length,
                    status: "failed",
                    error: error.message
                };

                errors.push(
                    "Table " + table + ": " + error.message
                );
            }
        }

        // =================================
        // 2. EXCEL BACKUP
        // =================================

        status.textContent = "Creating Excel workbook...";

        try {
            if (typeof XLSX === "undefined") {
                throw new Error("XLSX library not loaded");
            }

            const workbook = XLSX.utils.book_new();

            for (const table of tables) {
                if (!excelBackupData.hasOwnProperty(table)) continue;

                const rows = excelBackupData[table];

                const worksheet = rows.length
                    ? XLSX.utils.json_to_sheet(rows)
                    : XLSX.utils.aoa_to_sheet([
                        ["No records returned for this table"]
                    ]);

                XLSX.utils.book_append_sheet(
                    workbook,
                    worksheet,
                    table.substring(0, 31)
                );
            }

            const excelFile = XLSX.write(workbook, {
                bookType: "xlsx",
                type: "array"
            });

            zip.folder("Excel-Reports").file(
                "Complete-Database-Backup.xlsx",
                excelFile
            );

            summary.excel_backup = "success";

        } catch (error) {
            console.error("Excel backup error:", error);

            summary.excel_backup = "failed";
            errors.push("Excel backup: " + error.message);
        }

        // =================================
        // 3. STORAGE BACKUP
        // =================================

        const storageFolder = zip.folder("Storage");

        async function backupStorageFolder(bucketName, folderPath = "") {
            let offset = 0;
            const limit = 100;

            while (true) {
                const { data, error } = await dbClient
                    .storage
                    .from(bucketName)
                    .list(folderPath, {
                        limit,
                        offset
                    });

                if (error) throw error;

                const items = data || [];

                for (const item of items) {
                    const itemPath = folderPath
                        ? folderPath + "/" + item.name
                        : item.name;

                    // Folder
                    if (item.id === null) {
                        await backupStorageFolder(
                            bucketName,
                            itemPath
                        );
                        continue;
                    }

                    // File
                    status.textContent =
                        "Downloading: " + bucketName + "/" + itemPath;

                    const { data: fileData, error: downloadError } =
                        await dbClient.storage
                            .from(bucketName)
                            .download(itemPath);

                    if (downloadError) throw downloadError;

                    storageFolder
                        .folder(bucketName)
                        .file(itemPath, fileData);

                    summary.storage[bucketName].files++;
                }

                if (items.length < limit) break;

                offset += limit;
            }
        }

        for (const bucket of buckets) {
            summary.storage[bucket] = {
                files: 0,
                status: "success"
            };

            try {
                status.textContent = "Backing up storage: " + bucket;

                await backupStorageFolder(bucket);

            } catch (error) {
                console.error("Storage backup error:", bucket, error);

                summary.storage[bucket].status = "failed";
                summary.storage[bucket].error = error.message;

                errors.push(
                    "Storage " + bucket + ": " + error.message
                );
            }
        }

        // =================================
        // 4. BACKUP VALIDATION
        // =================================

        const totalRecords = Object.values(summary.tables)
            .reduce((sum, item) => sum + (item.records || 0), 0);

        const successfulTables = Object.values(summary.tables)
            .filter(item => item.status === "success").length;

        summary.total_records = totalRecords;
        summary.successful_tables = successfulTables;
        summary.total_tables = tables.length;

        // =================================
        // 5. BACKUP MANIFEST
        // =================================

        zip.file(
            "Backup-Information.json",
            JSON.stringify(summary, null, 2)
        );

        zip.file(
            "Backup-Warnings.txt",
            errors.length
                ? errors.join("\n")
                : "No errors reported."
        );

        // =================================
        // 6. PREVENT EMPTY BACKUP
        // =================================

        if (totalRecords === 0 && errors.length > 0) {
            throw new Error(
                "No database records could be backed up. Check table access and RLS policies."
            );
        }

        // =================================
        // 7. CREATE ZIP
        // =================================

        status.textContent = "Preparing ZIP download...";

        const zipBlob = await zip.generateAsync({
            type: "blob",
            compression: "DEFLATE",
            compressionOptions: {
                level: 6
            }
        });

        if (!zipBlob || zipBlob.size === 0) {
            throw new Error("Backup ZIP is empty");
        }

        const url = URL.createObjectURL(zipBlob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "ZOT-Backup-" + dateLabel + ".zip";

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 10000);

        // =================================
        // 8. SUCCESS MESSAGE
        // =================================

        if (errors.length > 0) {
            status.textContent =
                `Backup downloaded. ${totalRecords} records found. ` +
                `${errors.length} warning(s) — check Backup-Warnings.txt`;

            showToast("Backup downloaded with warnings");
        } else {
            status.textContent =
                `Backup complete! ${totalRecords} database records exported.`;

            showToast("Complete backup successful!", "success");
        }

    } catch (error) {
        console.error("Complete backup error:", error);

        status.textContent = "Backup failed: " + error.message;
        showToast("Backup failed: " + error.message, "error");

    } finally {
        button.disabled = false;
        button.textContent = "Download Complete Backup";
    }
}

async function renderCashClosing() {
    if (!isStaff()) {
        showToast("Staff submission is available only for staff.");
        return;
    }

    const today = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata"
    }).format(new Date());

    const { data: existing, error } = await dbClient
        .from("cash_closing_reports")
        .select("*")
        .eq("staff_id", currentUser.id)
        .eq("report_date", today)
        .maybeSingle();

    if (error) {
        console.error(error);
        showToast("Unable to load closing report.");
        return;
    }

    const report = existing || {};

    $("pageContent").innerHTML = `
        <div class="card cash-closing-card">
            <div class="dashboard-section-heading">
                <div>
                    <h2>Daily Cash & Closing Report</h2>
                    <p>Submit your campus daily closing details</p>
                </div>
            </div>

            <form id="cashClosingForm">

                <div class="form-group">
                    <label>Report Date</label>
                    <input type="date" value="${today}" disabled>
                </div>

                <h3>Day Sheet Closing</h3>

                <div class="form-group">
                    <label>Day Sheet Closing Status</label>
                    <select id="daySheetStatus" required>
                        <option value="">Select Status</option>
                        <option value="yes" ${report.day_sheet_status === "yes" ? "selected" : ""}>Yes</option>
                        <option value="no" ${report.day_sheet_status === "no" ? "selected" : ""}>No</option>
                    </select>
                </div>

                <div class="form-group" id="daySheetReasonGroup" style="display:none">
                    <label>Reason</label>
                    <textarea id="daySheetReason">${escapeHTML(report.day_sheet_reason || "")}</textarea>
                </div>

                <h3>Pocket Money Closing</h3>

                <div class="form-group">
                    <label>Pocket Money Closing Status</label>
                    <select id="pocketStatus" required>
                        <option value="">Select Status</option>
                        <option value="yes" ${report.pocket_money_closing_status === "yes" ? "selected" : ""}>Yes</option>
                        <option value="no" ${report.pocket_money_closing_status === "no" ? "selected" : ""}>No</option>
                    </select>
                </div>

                <div class="form-group" id="pocketReasonGroup" style="display:none">
                    <label>Reason</label>
                    <textarea id="pocketReason">${escapeHTML(report.pocket_money_closing_reason || "")}</textarea>
                </div>

                <h3>Cash on Hand</h3>

                <div class="form-group">
                    <label>Cash Payment (₹)</label>
                    <input type="number" id="cashPayment" min="0" step="0.01"
                        value="${report.cash_payment ?? 0}" required>
                </div>

                <div class="form-group">
                    <label>Card Payment (₹)</label>
                    <input type="number" id="cardPayment" min="0" step="0.01"
                        value="${report.card_payment ?? 0}" required>
                </div>

                <div class="form-group">
                    <label>Pocket Money Balance (₹)</label>
                    <input type="number" id="pocketBalance" min="0" step="0.01"
                        value="${report.pocket_money_balance ?? 0}" required>
                </div>

                <div class="form-group">
                    <label>Expenditure Balance (₹)</label>
                    <input type="number" id="expenditureBalance" min="0" step="0.01"
                        value="${report.expenditure_balance ?? 0}" required>
                </div>
<h3>GRN Status</h3>

<div class="form-group">
    <label>GRN Status (%)</label>
    <input
        type="number"
        id="grnStatus"
        min="0"
        max="100"
        step="0.01"
        placeholder="Enter GRN percentage"
        value="${report.grn_status ?? ""}"
        required
    >
</div>
                <h3>Students Reporting Status</h3>

                <div class="form-group">
                    <label>JR's (Optional)</label>
                    <input type="number" id="jrStudents" min="0"
                        value="${report.jr_students ?? ""}">
                </div>

                <div class="form-group">
                    <label>SR's (Optional)</label>
                    <input type="number" id="srStudents" min="0"
                        value="${report.sr_students ?? ""}">
                </div>

                <button type="submit" id="cashClosingSubmitBtn">
                    ${existing ? "Update Report" : "Submit Report"}
                </button>

</form>

<div class="card" id="grnResultCard" style="margin-top:20px;">
    <h3>GRN Status Overview</h3>

    <div style="
        display:flex;
        align-items:center;
        justify-content:center;
        gap:25px;
        flex-wrap:wrap;
        padding:20px 0;
    ">
        <div id="grnPieChart" style="
            width:150px;
            height:150px;
            border-radius:50%;
            background:conic-gradient(
                #16a34a 0% 0%,
                #e2e8f0 0% 100%
            );
            display:flex;
            align-items:center;
            justify-content:center;
        ">
            <div style="
                width:105px;
                height:105px;
                border-radius:50%;
                background:white;
                display:flex;
                align-items:center;
                justify-content:center;
                font-size:25px;
                font-weight:800;
                color:#16a34a;
            " id="grnPieValue">0%</div>
        </div>

        <div>
            <p><span style="color:#16a34a">●</span> GRN Status: <strong id="grnCompleted">0%</strong></p>
            <p><span style="color:#cbd5e1">●</span> Remaining: <strong id="grnRemaining">100%</strong></p>
        </div>
    </div>
</div>
</div>
    `;

    const dayStatus = $("daySheetStatus");
    const pocketStatus = $("pocketStatus");

    function updateReasonFields() {
        $("daySheetReasonGroup").style.display =
            dayStatus.value === "no" ? "block" : "none";

        $("pocketReasonGroup").style.display =
            pocketStatus.value === "no" ? "block" : "none";
    }

    dayStatus.addEventListener("change", updateReasonFields);
    pocketStatus.addEventListener("change", updateReasonFields);
    updateReasonFields();
updateGRNChart(report.grn_status ?? 0);

$("grnStatus").addEventListener("input", function () {
    updateGRNChart(this.value);
});
    $("cashClosingForm").addEventListener(
        "submit",
        submitCashClosingReport
    );
}
function updateGRNChart(value) {
    const percentage = Math.max(0, Math.min(100, Number(value) || 0));
    const remaining = 100 - percentage;

    $("grnPieChart").style.background =
        `conic-gradient(#16a34a 0% ${percentage}%, #e2e8f0 ${percentage}% 100%)`;

    $("grnPieValue").textContent = `${percentage}%`;
    $("grnCompleted").textContent = `${percentage}%`;
    $("grnRemaining").textContent = `${remaining}%`;
}
async function submitCashClosingReport(event) {
    event.preventDefault();

    const button = $("cashClosingSubmitBtn");
    button.disabled = true;
    button.textContent = "Saving...";

    const dayStatus = $("daySheetStatus").value;
    const pocketStatus = $("pocketStatus").value;
    const dayReason = $("daySheetReason").value.trim();
    const pocketReason = $("pocketReason").value.trim();
const grnStatus = Number($("grnStatus").value);

if (
    $("grnStatus").value.trim() === "" ||
    !Number.isFinite(grnStatus) ||
    grnStatus < 0 ||
    grnStatus > 100
) {
    showToast("Please enter a valid GRN percentage between 0 and 100.");
    button.disabled = false;
    button.textContent = "Submit Report";
    return;
}
    if (dayStatus === "no" && !dayReason) {
        showToast("Please enter the Day Sheet closing reason.");
        button.disabled = false;
        button.textContent = "Submit Report";
        return;
    }

    if (pocketStatus === "no" && !pocketReason) {
        showToast("Please enter the Pocket Money closing reason.");
        button.disabled = false;
        button.textContent = "Submit Report";
        return;
    }

    const numberValue = id =>
        Number($(id).value);

    const optionalNumber = id =>
        $(id).value.trim() === "" ? null : Number($(id).value);

    const values = {
        staff_id: currentUser.id,
        campus_id: currentProfile.campus_id,
        report_date: new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Kolkata"
        }).format(new Date()),

        day_sheet_status: dayStatus,
        day_sheet_reason: dayStatus === "no" ? dayReason : null,

        pocket_money_closing_status: pocketStatus,
        pocket_money_closing_reason: pocketStatus === "no" ? pocketReason : null,
grn_status: grnStatus,
        cash_payment: numberValue("cashPayment"),
        card_payment: numberValue("cardPayment"),
        pocket_money_balance: numberValue("pocketBalance"),
        expenditure_balance: numberValue("expenditureBalance"),

        jr_students: optionalNumber("jrStudents"),
        sr_students: optionalNumber("srStudents"),

        updated_at: new Date().toISOString()
    };

    try {
        if (
            Object.values(values).some(value =>
                typeof value === "number" &&
                (!Number.isFinite(value) || value < 0)
            )
        ) {
            throw new Error("Please enter valid non-negative amounts and counts.");
        }

        const { data: existing, error: checkError } = await dbClient
            .from("cash_closing_reports")
            .select("id")
            .eq("staff_id", currentUser.id)
            .eq("report_date", values.report_date)
            .maybeSingle();

        if (checkError) throw checkError;

        let result;

        if (existing) {
            result = await dbClient
                .from("cash_closing_reports")
                .update(values)
                .eq("id", existing.id);
        } else {
            result = await dbClient
                .from("cash_closing_reports")
                .insert(values);
        }

        if (result.error) throw result.error;

        showToast(existing
            ? "Cash & Closing Report updated successfully!"
            : "Cash & Closing Report submitted successfully!"
        );

        await renderCashClosing();

    } catch (error) {
        console.error("CASH CLOSING ERROR:", error);
        showToast(error.message || "Unable to save report.");
        button.disabled = false;
        button.textContent = "Submit Report";
    }
}
async function loadCashClosingReports() {
    const role = currentProfile?.role;

    if (!["superadmin", "zonal", "assistant_zonal", "staff"].includes(role)) {
        cashClosingCache = [];
        return;
    }

    if (role === "staff" && !currentUser?.id) {
        cashClosingCache = [];
        return;
    }

    let query = dbClient
        .from("cash_closing_reports")
        .select("*");

    if (role === "staff") {
        query = query.eq("staff_id", currentUser.id);
    }

    const { data, error } = await query
        .order("report_date", { ascending: false });

    if (error) {
        console.error("Cash Closing loading error:", error);
        cashClosingCache = [];
        return;
    }

    cashClosingCache = data || [];
    
}


async function renderCashClosingReports() {
    const content = $("pageContent");

    content.innerHTML = `
        <div class="card">
            <h2>Cash & Closing Reports</h2>
            <p>Campus-wise daily closing reports</p>
            <div id="cashClosingReportList">
                Loading reports...
            </div>
        </div>
    `;

    const list = $("cashClosingReportList");
    showDataLoader();

    try {
        const { data, error } = await dbClient
            .from("cash_closing_reports")
            .select("*")
            .order("report_date", { ascending: false });

        if (error) throw error;

        if (!data || data.length === 0) {
            list.innerHTML =
                "<p>No Cash & Closing Reports submitted yet.</p>";
            return;
        }

        const campusIds = [
            ...new Set(data.map(report => report.campus_id).filter(Boolean))
        ];

        const { data: campuses, error: campusError } = await dbClient
            .from("campuses")
            .select("id, campus_name")
            .in("id", campusIds);

        if (campusError) throw campusError;

        const campusMap = Object.fromEntries(
            (campuses || []).map(campus => [
                campus.id,
                campus.campus_name
            ])
        );

        list.innerHTML = data.map(report => {
            const staff = profilesCache.find(
                p => p.id === report.staff_id
            );

            const campusName =
                campusMap[report.campus_id] || "Campus not found";

            const grnEntered =
                report.grn_status !== null &&
                report.grn_status !== undefined &&
                report.grn_status !== "";

            const grnPercentage = grnEntered
                ? Math.max(0, Math.min(100, Number(report.grn_status)))
                : 0;

            const grnChart = grnEntered
                ? `
                    <div style="
                        width:130px;
                        height:130px;
                        border-radius:50%;
                        background:conic-gradient(
                            #16a34a 0% ${grnPercentage}%,
                            #e2e8f0 ${grnPercentage}% 100%
                        );
                        display:flex;
                        align-items:center;
                        justify-content:center;
                        margin:15px auto;
                    ">
                        <div style="
                            width:88px;
                            height:88px;
                            border-radius:50%;
                            background:white;
                            display:flex;
                            align-items:center;
                            justify-content:center;
                            font-size:20px;
                            font-weight:700;
                            color:#166534;
                        ">
                            ${grnPercentage}%
                        </div>
                    </div>

                    <div style="
                        display:flex;
                        justify-content:center;
                        gap:18px;
                        flex-wrap:wrap;
                        font-size:13px;
                    ">
                        <span>
                            <span style="color:#16a34a">●</span>
                            Completed: ${grnPercentage}%
                        </span>
                        <span>
                            <span style="color:#cbd5e1">●</span>
                            Remaining: ${(100 - grnPercentage).toFixed(2)}%
                        </span>
                    </div>
                `
                : `
                    <p style="color:#64748b;text-align:center">
                        GRN status not entered
                    </p>
                `;

            return `
                <div class="card" style="margin-top:15px">

                    <h3>${escapeHTML(staff?.full_name || "Staff")}</h3>

                    <p>Campus: ${escapeHTML(campusName)}</p>

                    <p>Date: ${escapeHTML(report.report_date || "")}</p>

                    <hr>

                    <h3>GRN Status</h3>

                    ${grnChart}

                    <hr>

                    <p>Day Sheet:
                    ${report.day_sheet_status === "yes"
                        ? "Completed"
                        : "Not Completed"}</p>

                    ${report.day_sheet_reason ? `
                        <p>Reason:
                        ${escapeHTML(report.day_sheet_reason)}</p>
                    ` : ""}

                    <p>Pocket Money Closing:
                    ${report.pocket_money_closing_status === "yes"
                        ? "Completed"
                        : "Not Completed"}</p>

                    ${report.pocket_money_closing_reason ? `
                        <p>Reason:
                        ${escapeHTML(report.pocket_money_closing_reason)}</p>
                    ` : ""}

                    <p>Cash Payment: ₹${Number(report.cash_payment || 0).toLocaleString("en-IN")}</p>

                    <p>Card Payment: ₹${Number(report.card_payment || 0).toLocaleString("en-IN")}</p>

                    <p>Pocket Money Balance: ₹${Number(report.pocket_money_balance || 0).toLocaleString("en-IN")}</p>

                    <p>Expenditure Balance: ₹${Number(report.expenditure_balance || 0).toLocaleString("en-IN")}</p>

                    <p>JR Students: ${report.jr_students ?? "-"}</p>

                    <p>SR Students: ${report.sr_students ?? "-"}</p>

                </div>
            `;
        }).join("");

    } catch (error) {
        console.error("CASH CLOSING REPORT ERROR:", error);

        list.innerHTML = `
            <p style="color:#dc2626">
                Unable to load reports: ${escapeHTML(error.message)}
            </p>
        `;
    } finally {
        hideDataLoader();
    }
}


async function getCashClosingExportData() {
    const { data, error } = await dbClient
        .from("cash_closing_reports")
        .select("*")
        .order("report_date", { ascending: false });

    if (error) {
        console.error("Cash Closing Fetch Error:", error);
        showToast(error.message || "Unable to load reports");
        return null;
    }

    return data || [];
}
// GET CASH CLOSING REPORTS
// ==========================================
// GET CASH CLOSING REPORTS
// ==========================================

async function getCashClosingExportData() {
    const { data, error } = await dbClient
        .from("cash_closing_reports")
        .select("*")
        .order("report_date", { ascending: false });
    
    if (error) {
        console.error("Cash Closing Fetch Error:", error);
        showToast(error.message || "Unable to load reports");
        return null;
    }
    
    return data || [];
}


// ==========================================
// DOWNLOAD CASH CLOSING EXCEL
// ==========================================

async function downloadCashClosingExcel() {
    
    if (typeof XLSX === "undefined") {
        showToast("Excel library not loaded");
        return;
    }
    
    const records = await getCashClosingExportData();
    
    if (!records || records.length === 0) {
        showToast("No Cash Closing Reports found");
        return;
    }
    
    const campusIds = [...new Set(records.map(r => r.campus_id))];
    const staffIds = [...new Set(records.map(r => r.staff_id))];
    
    // FETCH CAMPUS DETAILS
    const { data: campuses, error: campusError } = await dbClient
        .from("campuses")
        .select("id, campus_name")
        .in("id", campusIds);
    
    if (campusError) {
        console.error("CAMPUS FETCH ERROR:", campusError);
        showToast(campusError.message || "Campus fetch failed");
        return;
    }
    
    // FETCH STAFF DETAILS
    const { data: staffMembers, error: staffError } = await dbClient
        .from("profiles")
        .select("id, full_name")
        .in("id", staffIds);
    
    if (staffError) {
        console.error("STAFF FETCH ERROR:", staffError);
        showToast(staffError.message || "Staff fetch failed");
        return;
    }
    
    // CREATE NAME MAPS
    const campusMap = Object.fromEntries(
        (campuses || []).map(c => [c.id, c.campus_name])
    );
    
    const staffMap = Object.fromEntries(
        (staffMembers || []).map(s => [s.id, s.full_name])
    );
    
    // PREPARE EXCEL ROWS
    const rows = records.map(r => ({
        "Date": r.report_date,
        "Staff Name": staffMap[r.staff_id] || "N/A",
        "Campus": campusMap[r.campus_id] || "N/A",
        "Day Sheet Status": r.day_sheet_status,
        "Day Sheet Reason": r.day_sheet_reason || "",
        "Pocket Money Closing": r.pocket_money_closing_status,
        "Pocket Money Reason": r.pocket_money_closing_reason || "",
        "Cash Payment (₹)": Number(r.cash_payment || 0),
        "Card Payment (₹)": Number(r.card_payment || 0),
        "Pocket Money Balance (₹)": Number(r.pocket_money_balance || 0),
        "Expenditure Balance (₹)": Number(r.expenditure_balance || 0),
        "JR Students": r.jr_students ?? "",
        "SR Students": r.sr_students ?? ""
    }));
    
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    
    XLSX.utils.book_append_sheet(
        workbook,
        worksheet,
        "Cash Closing Reports"
    );
    
    XLSX.writeFile(
        workbook,
        "Cash_Closing_Reports.xlsx"
    );
    
    showToast("Excel downloaded successfully");
}


// ==========================================
// DOWNLOAD CASH CLOSING PDF
// ==========================================

async function downloadCashClosingPDF() {
    
    if (!window.jspdf || !window.jspdf.jsPDF) {
        showToast("PDF library not loaded");
        return;
    }
    
    const records = await getCashClosingExportData();
    
    if (!records || records.length === 0) {
        showToast("No Cash Closing Reports found");
        return;
    }
    
    const campusIds = [...new Set(records.map(r => r.campus_id))];
    const staffIds = [...new Set(records.map(r => r.staff_id))];
    
    // FETCH CAMPUS DETAILS
    const { data: campuses, error: campusError } = await dbClient
        .from("campuses")
        .select("id, campus_name")
        .in("id", campusIds);
    
    if (campusError) {
        console.error("CAMPUS FETCH ERROR:", campusError);
        showToast(campusError.message || "Campus fetch failed");
        return;
    }
    
    // FETCH STAFF DETAILS
    const { data: staffMembers, error: staffError } = await dbClient
        .from("profiles")
        .select("id, full_name")
        .in("id", staffIds);
    
    if (staffError) {
        console.error("STAFF FETCH ERROR:", staffError);
        showToast(staffError.message || "Staff fetch failed");
        return;
    }
    
    // CREATE NAME MAPS
    const campusMap = Object.fromEntries(
        (campuses || []).map(c => [c.id, c.campus_name])
    );
    
    const staffMap = Object.fromEntries(
        (staffMembers || []).map(s => [s.id, s.full_name])
    );
    
    const { jsPDF } = window.jspdf;
    
    const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a3"
    });
    
    // PREPARE PDF ROWS
    const rows = records.map(r => [
        r.report_date || "",
        staffMap[r.staff_id] || "N/A",
        campusMap[r.campus_id] || "N/A",
        r.day_sheet_status || "",
        r.day_sheet_reason || "-",
        r.pocket_money_closing_status || "",
        r.pocket_money_closing_reason || "-",
        Number(r.cash_payment || 0).toFixed(2),
        Number(r.card_payment || 0).toFixed(2),
        Number(r.pocket_money_balance || 0).toFixed(2),
        Number(r.expenditure_balance || 0).toFixed(2),
        r.jr_students ?? "-",
        r.sr_students ?? "-"
    ]);
    
    doc.setFontSize(16);
    doc.text("Cash & Closing Reports", 14, 15);
    
    doc.autoTable({
        startY: 22,
        
        head: [
            [
                "Date",
                "Staff",
                "Campus",
                "Day Sheet",
                "Reason",
                "Pocket Closing",
                "Reason",
                "Cash (Rs.)",
                "Card (Rs.)",
                "Pocket Balance",
                "Expenditure",
                "JR",
                "SR"
            ]
        ],
        
        body: rows,
        
        styles: {
            fontSize: 7,
            cellPadding: 2,
            overflow: "linebreak"
        },
        
        headStyles: {
            fillColor: [25, 45, 85]
        },
        
        margin: {
            left: 10,
            right: 10
        }
    });
    
    doc.save("Cash_Closing_Reports.pdf");
    
    showToast("PDF downloaded successfully");
}

function renderDaysheetSubmission() {
    const today = new Date().toLocaleDateString("en-CA");

    $("pageContent").innerHTML = `
        <div class="page-heading">
            <h1>Daysheet Submission</h1>
            <p>Upload your daily daysheet image</p>
        </div>

        <div class="card">
            <form id="daysheetForm">

                <div class="form-group">
                    <label>Submission Date</label>
                    <input type="date"
                           id="daysheetDate"
                           value="${today}"
                           required>
                </div>

                <div class="form-group">
                    <label>Daysheet Image</label>
                    <input type="file"
                           id="daysheetImage"
                           accept="image/jpeg,image/png,image/webp"
                           required>
                    <small>Maximum file size: 5 MB</small>
                </div>

                <div id="daysheetPreview"></div>

                <button type="submit"
                        class="btn btn-primary"
                        id="daysheetSubmitBtn">
                    Submit Daysheet
                </button>

            </form>
        </div>
    `;

    const imageInput = $("daysheetImage");

    imageInput.addEventListener("change", () => {
        const file = imageInput.files[0];
        const preview = $("daysheetPreview");

        if (!file) {
            preview.innerHTML = "";
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            showToast("Image must be below 5 MB");
            imageInput.value = "";
            preview.innerHTML = "";
            return;
        }

        preview.innerHTML = `
            <img src="${URL.createObjectURL(file)}"
                 alt="Daysheet preview"
                 style="max-width:100%;max-height:300px;
                        object-fit:contain;border-radius:10px;
                        margin:12px 0;">
        `;
    });

    $("daysheetForm").addEventListener(
        "submit",
        submitDaysheet
    );
}

async function submitDaysheet(event) {
    event.preventDefault();

    const button = $("daysheetSubmitBtn");
    const file = $("daysheetImage").files[0];
    const reportDate = $("daysheetDate").value;

    if (!file || !reportDate) {
        showToast("Please select date and image");
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        showToast("Image must be below 5 MB");
        return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        showToast("Only JPG, PNG and WEBP images are allowed");
        return;
    }

    const staffId = currentProfile.id;
    const campusId = currentProfile.campus_id;

    if (!staffId || !campusId) {
        showToast("Staff profile or campus information missing");
        return;
    }

    button.disabled = true;
    button.textContent = "Uploading...";

    try {
        const fileName =
            `${staffId}/${Date.now()}-${crypto.randomUUID()}.${file.type.split("/")[1]}`;

        const { error: uploadError } = await dbClient.storage
            .from("daysheet-images")
            .upload(fileName, file, {
                contentType: file.type,
                upsert: false
            });

        if (uploadError) throw uploadError;

        const { error: insertError } = await dbClient
            .from("daysheet_submissions")
            .insert({
                staff_id: staffId,
                campus_id: campusId,
                image_path: fileName,
                report_date: reportDate
            });

        if (insertError) {
            await dbClient.storage
                .from("daysheet-images")
                .remove([fileName]);

            throw insertError;
        }

        showToast("Daysheet submitted successfully!");
        renderDaysheetSubmission();

    } catch (error) {
        console.error("DAYSHEET SUBMISSION ERROR:", error);
        showToast("Submission failed: " + error.message);

    } finally {
        const submitButton = $("daysheetSubmitBtn");
        if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = "Submit Daysheet";
        }
    }
}
async function loadDaysheetSubmissions() {
    const role = currentProfile?.role;

    if (!["superadmin", "zonal", "assistant_zonal", "staff"].includes(role)) {
        daysheetCache = [];
        return;
    }

    if (role === "staff" && !currentUser?.id) {
        daysheetCache = [];
        return;
    }

    let query = dbClient
        .from("daysheet_submissions")
        .select("*");

    if (role === "staff") {
        query = query.eq("staff_id", currentUser.id);
    }

    const { data, error } = await query
        .order("report_date", { ascending: false });

    if (error) {
        console.error("Daysheet loading error:", error);
        daysheetCache = [];
        return;
    }

    daysheetCache = data || [];
}
async function renderDaysheetReports() {
    const container = $("daysheetRecordsContainer");
    if (!container) return;

    try {
        const { data, error } = await dbClient
            .from("daysheet_submissions")
            .select("*")
            .order("submitted_at", { ascending: false });

        if (error) throw error;

        if (!data || data.length === 0) {
            container.innerHTML = "<p>No Daysheet submissions found.</p>";
            return;
        }

        const staffIds = [...new Set(data.map(r => r.staff_id))];
        const campusIds = [...new Set(data.map(r => r.campus_id))];

        const { data: staff, error: staffError } = await dbClient
            .from("profiles")
            .select("id, full_name, department")
            .in("id", staffIds);

        if (staffError) throw staffError;

        const { data: campuses, error: campusError } = await dbClient
            .from("campuses")
            .select("id, campus_name")
            .in("id", campusIds);

        if (campusError) throw campusError;

        const staffMap = Object.fromEntries(
            (staff || []).map(s => [s.id, s])
        );

        const campusMap = Object.fromEntries(
            (campuses || []).map(c => [c.id, c.campus_name])
        );

        const records = await Promise.all(data.map(async report => {
            const { data: signedData, error: signedError } =
                await dbClient.storage
                    .from("daysheet-images")
                    .createSignedUrl(report.image_path, 3600);

            if (signedError) {
                console.error("Image URL error:", signedError);
            }

            return {
                ...report,
                imageUrl: signedData?.signedUrl || null
            };
        }));

        container.innerHTML = `
            <p><strong>Total submissions: ${records.length}</strong></p>

<div class="table-responsive daysheet-scroll-wrapper">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Date</th>
                            <th>Time</th>
                            <th>Employee</th>
                            <th>Designation</th>
                            <th>Campus</th>
                            <th>Daysheet Image</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${records.map(report => {
                            const employee = staffMap[report.staff_id] || {};

                            return `
                                <tr>
                                    <td>${escapeHTML(report.report_date || "")}</td>
                                    <td>${escapeHTML(
                                        report.submitted_at
                                            ? new Date(report.submitted_at).toLocaleTimeString("en-IN")
                                            : ""
                                    )}</td>
                                    <td>${escapeHTML(employee.full_name || "Unknown")}</td>
                                    <td>${escapeHTML(employee.department || "-")}</td>
                                    <td>${escapeHTML(campusMap[report.campus_id] || "Unknown")}</td>
                                    <td>
                                        ${report.imageUrl
                                            ? `
                                                <a href="${report.imageUrl}"
                                                   target="_blank"
                                                   rel="noopener">
                                                    <img src="${report.imageUrl}"
                                                         alt="Daysheet"
                                                         style="width:100px;height:100px;
                                                         object-fit:cover;border-radius:8px;">
                                                </a>
                                                <br>
                                                <a href="${report.imageUrl}"
                                                   download="daysheet-image">
                                                    View / Download
                                                </a>
                                              `
                                            : "Image unavailable"}
                                    </td>
                                </tr>
                            `;
                        }).join("")}
                    </tbody>
                </table>
            </div>
        `;

    } catch (error) {
        console.error("DAYSHEET REPORT ERROR:", error);

        container.innerHTML = `
            <p style="color:#dc2626">
                Unable to load Daysheet Reports:
                ${escapeHTML(error.message)}
            </p>
        `;
    }
}

async function getDaysheetExportData() {
    const { data, error } = await dbClient
        .from("daysheet_submissions")
        .select("*")
        .order("submitted_at", { ascending: false });

    if (error) throw error;

    const records = data || [];

    if (!records.length) {
        throw new Error("No Daysheet records available");
    }

    const staffIds = [...new Set(records.map(r => r.staff_id))];
    const campusIds = [...new Set(records.map(r => r.campus_id))];

    const { data: staff, error: staffError } = await dbClient
        .from("profiles")
        .select("id, full_name, department")
        .in("id", staffIds);

    if (staffError) throw staffError;

    const { data: campuses, error: campusError } = await dbClient
        .from("campuses")
        .select("id, campus_name")
        .in("id", campusIds);

    if (campusError) throw campusError;

    const staffMap = Object.fromEntries(
        (staff || []).map(s => [s.id, s])
    );

    const campusMap = Object.fromEntries(
        (campuses || []).map(c => [c.id, c.campus_name])
    );

    return Promise.all(records.map(async r => {
        const { data: signed, error: signedError } = await dbClient.storage
            .from("daysheet-images")
            .createSignedUrl(r.image_path, 3600);

        if (signedError) {
            console.error("Signed URL error:", signedError);
        }

        return {
            ...r,
            employee: staffMap[r.staff_id] || {},
            campusName: campusMap[r.campus_id] || "Unknown",
            imageUrl: signed?.signedUrl || null
        };
    }));
}


// Convert image URL to Base64
async function daysheetImageToBase64(url) {
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error("Unable to download a daysheet image");
    }

    const blob = await response.blob();

    return await new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;

        reader.readAsDataURL(blob);
    });
}


// DOWNLOAD EXCEL WITH IMAGES
async function downloadDaysheetExcel() {
    try {
        showToast("Preparing Excel...");

        const records = await getDaysheetExportData();

        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet("Daysheet Reports");

        sheet.columns = [
            { header: "Date", key: "date", width: 15 },
            { header: "Time", key: "time", width: 15 },
            { header: "Employee", key: "employee", width: 25 },
            { header: "Department", key: "department", width: 20 },
            { header: "Campus", key: "campus", width: 25 },
            { header: "Daysheet Image", key: "image", width: 22 }
        ];

        sheet.getRow(1).font = { bold: true };
        sheet.getRow(1).height = 25;

        for (const record of records) {
            const row = sheet.addRow({
                date: record.report_date || "",
                time: record.submitted_at
                    ? new Date(record.submitted_at).toLocaleTimeString("en-IN")
                    : "",
                employee: record.employee.full_name || "Unknown",
                department: record.employee.department || "-",
                campus: record.campusName,
                image: ""
            });

            row.height = 85;

            if (record.imageUrl) {
                try {
                    const base64 = await daysheetImageToBase64(
                        record.imageUrl
                    );

                    const extension = base64.startsWith("data:image/png")
                        ? "png"
                        : base64.startsWith("data:image/webp")
                        ? "webp"
                        : "jpeg";

                    const imageId = workbook.addImage({
                        base64: base64.split(",")[1],
                        extension
                    });

                    sheet.addImage(imageId, {
                        tl: { col: 5, row: row.number - 1 },
                        br: { col: 6, row: row.number }
                    });

                } catch (imageError) {
                    console.error("Excel image error:", imageError);
                    row.getCell(6).value = "Image unavailable";
                }
            }
        }

        sheet.views = [{ state: "frozen", ySplit: 1 }];

        const buffer = await workbook.xlsx.writeBuffer();

        const blob = new Blob([buffer], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        });

        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "Daysheet_Reports.xlsx";
        link.click();

        URL.revokeObjectURL(link.href);

        showToast("Excel downloaded successfully!");

    } catch (error) {
        console.error("DAYSHEET EXCEL ERROR:", error);
        showToast("Excel download failed: " + error.message);
    }
}


// DOWNLOAD PDF WITH IMAGES
async function downloadDaysheetPDF() {
    try {
        showToast("Preparing PDF with images...");

        const records = await getDaysheetExportData();
        const { jsPDF } = window.jspdf;

        const pdf = new jsPDF({
            orientation: "portrait",
            unit: "mm",
            format: "a4"
        });

        for (let i = 0; i < records.length; i++) {
            const record = records[i];

            if (i > 0) pdf.addPage();

            pdf.setFontSize(17);
            pdf.text("Daysheet Report", 15, 18);

            pdf.setFontSize(10);

            const details = [
                `Date: ${record.report_date || "-"}`,
                `Time: ${record.submitted_at
                    ? new Date(record.submitted_at).toLocaleTimeString("en-IN")
                    : "-"}`,
                `Employee: ${record.employee.full_name || "Unknown"}`,
                `Department: ${record.employee.department || "-"}`,
                `Campus: ${record.campusName}`
            ];

            let y = 32;

            details.forEach(line => {
                pdf.text(line, 15, y);
                y += 8;
            });

            if (record.imageUrl) {
                try {
                    const imageData = await daysheetImageToBase64(
                        record.imageUrl
                    );

                    const format = imageData.startsWith("data:image/png")
                        ? "PNG"
                        : "JPEG";

                    const imageProperties = pdf.getImageProperties(imageData);

                    const maxWidth = 180;
                    const maxHeight = 185;

                    const ratio = Math.min(
                        maxWidth / imageProperties.width,
                        maxHeight / imageProperties.height
                    );

                    const width = imageProperties.width * ratio;
                    const height = imageProperties.height * ratio;

                    pdf.addImage(
                        imageData,
                        format,
                        15,
                        y + 5,
                        width,
                        height
                    );

                } catch (imageError) {
                    console.error("PDF image error:", imageError);
                    pdf.text("Image unavailable", 15, y + 8);
                }
            } else {
                pdf.text("Image unavailable", 15, y + 8);
            }
        }

        pdf.save("Daysheet_Reports.pdf");

        showToast("PDF downloaded successfully!");

    } catch (error) {
        console.error("DAYSHEET PDF ERROR:", error);
        showToast("PDF download failed: " + error.message);
    }
}

// =====================================
// EMERGENCY NOTIFICATIONS
// =====================================

let emergencyChannel = null;

function canSendEmergencyNotification() {
    return ["superadmin", "zonal", "assistant_zonal"]
        .includes(currentProfile?.role);
}

// Send notification
async function sendEmergencyNotification() {
    const input = document.getElementById("emergencyMessage");
    const button = document.getElementById("sendEmergencyBtn");

    const message = input?.value.trim();

    if (!message) {
        showToast("Please enter an emergency message");
        return;
    }

    if (!canSendEmergencyNotification()) {
        showToast("You don't have permission");
        return;
    }

    button.disabled = true;
    button.textContent = "Sending...";

    try {
        const { error } = await dbClient
            .from("emergency_notifications")
            .insert({
                sender_id: currentProfile.id,
                message: message
            });

        if (error) throw error;

        input.value = "";
        showToast("Emergency notification sent!");
        await loadEmergencyNotifications();

    } catch (error) {
        console.error("EMERGENCY SEND ERROR:", error);
        showToast("Unable to send: " + error.message);

    } finally {
        button.disabled = false;
        button.textContent = "Send Notification";
    }
}


// Load notifications
async function loadEmergencyNotifications() {
    const list = document.getElementById("notificationList");
    const count = document.getElementById("notificationCount");
const sendBox = document.getElementById("emergencySendBox");

if (sendBox) {
    sendBox.style.display =
        canSendEmergencyNotification() ? "block" : "none";
}
    if (!currentProfile?.id) return;

    try {
        const { data: notifications, error } = await dbClient
            .from("emergency_notifications")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(50);

        if (error) throw error;

        const { data: reads, error: readError } = await dbClient
            .from("emergency_notification_reads")
            .select("notification_id")
            .eq("user_id", currentProfile.id);

        if (readError) throw readError;

        const readIds = new Set(
            (reads || []).map(item => item.notification_id)
        );

        const unread = (notifications || []).filter(
            item => !readIds.has(item.id)
        );

        
const totalCount = (notifications || []).length;
const unreadCount = unread.length;
const readCount = totalCount - unreadCount;

// Bell badge
if (count) {
    count.textContent = unreadCount > 99 ? "99+" : unreadCount;
    count.style.display = unreadCount > 0 ? "flex" : "none";
}

// Read / Unread summary
if (list) {
    list.innerHTML = `
        <div class="notification-summary">
            <span>Total: ${totalCount}</span>
            <span class="unread-label">Unread: ${unreadCount}</span>
            <span class="read-label">Read: ${readCount}</span>
        </div>

        ${
            totalCount === 0
            ? "<p>No notifications yet.</p>"
            : notifications.map(item => {
                const isRead = readIds.has(item.id);

                return `
                    <div class="notification-item ${isRead ? "read" : "unread"}">
                        <div class="notification-message">
                            ${escapeHTML(item.message)}
                        </div>

                        <small>
                            ${new Date(item.created_at).toLocaleString("en-IN")}
                        </small>

                        <strong class="${isRead ? "read-label" : "unread-label"}">
                            ${isRead ? "✓ Read" : "● Unread"}
                        </strong>

                        ${
                            !isRead
                            ? `<button class="btn btn-primary"
                                onclick="markEmergencyAsRead('${item.id}')">
                                Mark as Read
                               </button>`
                            : ""
                        }
                    </div>
                `;
            }).join("")
        }
    `;
}


    } catch (error) {
        console.error("NOTIFICATION LOAD ERROR:", error);
        if (list) {
            list.innerHTML = "<p>Unable to load notifications.</p>";
        }
    }
}


// Mark notification as read
async function markEmergencyAsRead(notificationId) {
    try {
        const { error } = await dbClient
            .from("emergency_notification_reads")
            .insert({
                notification_id: notificationId,
                user_id: currentProfile.id
            });

        if (error && error.code !== "23505") throw error;

        await loadEmergencyNotifications();

    } catch (error) {
        console.error("MARK READ ERROR:", error);
        showToast("Unable to update notification");
    }
}


// Realtime listener
function startEmergencyNotificationUpdates() {
    if (emergencyChannel) {
        dbClient.removeChannel(emergencyChannel);
    }

    emergencyChannel = dbClient
        .channel("emergency-notifications-live")
        .on(
            "postgres_changes",
            {
                event: "INSERT",
                schema: "public",
                table: "emergency_notifications"
            },
            () => {
                loadEmergencyNotifications();
                showToast("New emergency notification received!");
            }
        )
        .subscribe();
}
function toggleNotificationPanel() {
    const panel = document.getElementById("notificationPanel");

    if (!panel) return;

    const isHidden = panel.style.display === "none";
    panel.style.display = isHidden ? "block" : "none";

    if (isHidden) loadEmergencyNotifications();
}
function canEditCampus(campus) {
    if (isSuperAdmin()) return true;

    if (
        currentProfile?.role !== "zonal" &&
        currentProfile?.role !== "assistant_zonal"
    ) {
        return false;
    }

    return zoneAssignmentsCache.some(a =>
        a.zone_id === campus.zone_id &&
        a.user_id === currentUser.id
    );
}
document.addEventListener("click", function (e) {

    const sidebar = document.getElementById("sidebar");
    const menuToggle = document.getElementById("menuToggle");

    if (!sidebar || !menuToggle) return;

    // Sidebar open unda check
    if (!sidebar.classList.contains("active")) return;

    // Sidebar lopala or menu button meeda click chesthe close cheyyodhu
    if (sidebar.contains(e.target) || menuToggle.contains(e.target)) return;

    // Bayata ekkada click chesina close
    sidebar.classList.remove("active");

});
document.addEventListener("click", function (e) {

    const sidebar = $("sidebar");
    const menuToggle = $("menuToggle");

    // Sidebar open lekunte return
    if (!sidebar.classList.contains("open")) return;

    // Sidebar lopala click chesthe close cheyyodhu
    if (sidebar.contains(e.target)) return;

    // Menu button click ni ignore cheyyi
    if (menuToggle.contains(e.target)) return;

    // Bayata click chesthe sidebar close
    sidebar.classList.remove("open");

});

/* =====================================
   CAMPUS PROBLEMS MODULE
   Uses existing dbClient from script.js
===================================== */


function problemEscape(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function problemDate(value) {
    return value ? new Date(value).toLocaleString("en-IN") : "-";
}

function problemStatusLabel(status) {
    return {
        reported: "Reported",
        under_review: "Under Review",
        in_progress: "In Progress",
        resolved: "Resolved",
        closed: "Closed"
    }[status] || status;
}

async function getProblemCampusName(campusId) {
    const { data } = await dbClient
        .from("campuses")
        .select("campus_name")
        .eq("id", campusId)
        .maybeSingle();

    return data?.campus_name || "Campus";
}

/* =====================================
   STAFF: RAISE NEW PROBLEM
===================================== */

async function renderMyCampusProblems() {
    const content = $("pageContent");

    content.innerHTML = `
        <div class="card">
            <h3>Report a Campus Problem</h3>

            <form id="campusProblemForm">
                <label>Category</label>
                <select id="problemCategory" required>
                    <option value="">Select Category</option>
                    ${CAMPUS_PROBLEM_CATEGORIES.map(item =>
                        `<option value="${item}">${item}</option>`
                    ).join("")}
                </select>

                <label>Problem Title</label>
                <input id="problemTitle"
                    type="text"
                    maxlength="150"
                    required
                    placeholder="Enter problem title">

                <label>Description</label>
                <textarea id="problemDescription"
                    rows="4"
                    placeholder="Explain the problem"></textarea>

                <label>Priority</label>
                <select id="problemPriority">
                    <option value="low">Low</option>
                    <option value="medium" selected>Medium</option>
                    <option value="high">High</option>
                </select>

                <label>Photo (Optional)</label>
                <input id="problemPhoto"
                    type="file"
                    accept="image/jpeg,image/png,image/webp">

                <button type="submit">Submit Problem</button>
            </form>
        </div>

        <div class="card">
            <h3>My Reported Problems</h3>
            <div id="myProblemList">Loading...</div>
        </div>
    `;

    document.getElementById("campusProblemForm")
        .addEventListener("submit", submitCampusProblem);

        showDataLoader();
    try {
        await loadMyCampusProblems();
    } finally {
        hideDataLoader();
    }
}

/* =====================================
   SUBMIT PROBLEM
===================================== */

async function submitCampusProblem(event) {
    event.preventDefault();

    const profile = currentProfile;

    if (!profile?.id || !profile?.campus_id) {
        showToast("Your staff campus profile is missing");
        return;
    }

    const title = document.getElementById("problemTitle").value.trim();
    const category = document.getElementById("problemCategory").value;
    const description = document.getElementById("problemDescription").value.trim();
    const priority = document.getElementById("problemPriority").value;
    const photo = document.getElementById("problemPhoto").files[0];

    if (!title || !category) {
        showToast("Please fill required fields");
        return;
    }

    if (photo && photo.size > 5 * 1024 * 1024) {
        showToast("Photo must be below 5 MB");
        return;
    }

    const submitButton = event.target.querySelector("button[type='submit']");
    submitButton.disabled = true;
    submitButton.textContent = "Submitting...";

    try {
        const { data: issue, error } = await dbClient
            .from("campus_problems")
            .insert({
                campus_id: profile.campus_id,
                reported_by: profile.id,
                category,
                title,
                description,
                priority
            })
            .select()
            .single();

        if (error) throw error;

        if (photo) {
            const extension = photo.name.split(".").pop().toLowerCase();
            const filePath = `${issue.id}/photo.${extension}`;

            const { error: uploadError } = await dbClient.storage
                .from("campus-problem-photos")
                .upload(filePath, photo, {
                    contentType: photo.type,
                    upsert: false
                });

            if (uploadError) {
                console.error("Photo upload error:", uploadError);
                showToast("Problem saved, but photo upload failed");
            } else {
                const { error: updateError } = await dbClient
                    .from("campus_problems")
                    .update({ photo_path: filePath })
                    .eq("id", issue.id);

                if (updateError) {
                    console.error(updateError);
                    showToast("Problem saved, but photo path update failed");
                }
            }
        }

        showToast("Campus problem submitted successfully");

        event.target.reset();
        await loadMyCampusProblems();

    } catch (error) {
        console.error("Campus problem submission:", error);
        showToast(error.message || "Unable to submit problem");
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Submit Problem";
    }
}

/* =====================================
   STAFF: MY PROBLEMS
===================================== */

async function loadMyCampusProblems() {
    const list = document.getElementById("myProblemList");
    if (!list) return;

    list.innerHTML = "Loading...";

    const { data, error } = await dbClient
        .from("campus_problems")
        .select("*")
        .eq("reported_by", currentProfile.id)
        .order("created_at", { ascending: false });

    if (error) {
        console.error(error);
        list.innerHTML = "Unable to load problems.";
        return;
    }

    if (!data?.length) {
        list.innerHTML = "<p>No problems reported yet.</p>";
        return;
    }

    list.innerHTML = data.map(issue => `
        <div class="problem-item">
            <h4>${problemEscape(issue.title)}</h4>
            <p>Category: ${problemEscape(issue.category)}</p>
            <p>Priority: ${problemEscape(issue.priority)}</p>
            <p>Status: <strong>${problemEscape(problemStatusLabel(issue.status))}</strong></p>
            <p>Reported: ${problemDate(issue.created_at)}</p>
            <p>Remarks: ${problemEscape(issue.zonal_remarks || "No remarks yet")}</p>
            ${issue.photo_path ? `
                <button type="button"
                    onclick="viewCampusProblemPhoto('${problemEscape(issue.photo_path)}')">
                    View Photo
                </button>
            ` : ""}
        </div>
    `).join("");
}

/* =====================================
   ZONAL / SUPER ADMIN PROBLEM MANAGEMENT
===================================== */

async function renderCampusProblems() {
    const content = $("pageContent");

    content.innerHTML = `
        <div class="card">
            <h3>Campus Problems</h3>

            <input id="problemSearch"
                type="search"
                placeholder="Search problems..."
                style="width:100%;">

            <select id="problemStatusFilter">
                <option value="">All Statuses</option>
                ${CAMPUS_PROBLEM_STATUSES.map(status =>
                    `<option value="${status}">${problemStatusLabel(status)}</option>`
                ).join("")}
            </select>

            <div id="campusProblemList">Loading...</div>
        </div>
    `;

    document.getElementById("problemSearch")
        .addEventListener("input", filterCampusProblems);

    document.getElementById("problemStatusFilter")
        .addEventListener("change", filterCampusProblems);

    showDataLoader();
try {
    await loadCampusProblems();
} finally {
    hideDataLoader();
}
}

let campusProblemCache = [];

async function loadCampusProblems() {
    const list = document.getElementById("campusProblemList");
    if (!list) return;

    list.innerHTML = "Loading...";

    const { data, error } = await dbClient
        .from("campus_problems")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        console.error(error);
        list.innerHTML = "Unable to load campus problems.";
        return;
    }

    campusProblemCache = data || [];
    await filterCampusProblems();
}

async function filterCampusProblems() {
    const list = document.getElementById("campusProblemList");
    if (!list) return;

    const search = (
        document.getElementById("problemSearch")?.value || ""
    ).toLowerCase();

    const status = document.getElementById("problemStatusFilter")?.value || "";

    const filtered = campusProblemCache.filter(issue => {
       const matchesSearch =
    (issue.title || "").toLowerCase().includes(search) ||
    (issue.category || "").toLowerCase().includes(search) ||
    (issue.description || "").toLowerCase().includes(search);

        const matchesStatus = !status || issue.status === status;

        return matchesSearch && matchesStatus;
    });

    if (!filtered.length) {
        list.innerHTML = "<p>No matching problems found.</p>";
        return;
    }

    const campusIds = [...new Set(filtered.map(item => item.campus_id))];

    const { data: campuses } = await dbClient
        .from("campuses")
        .select("id,campus_name")
        .in("id", campusIds);

    const campusMap = Object.fromEntries(
        (campuses || []).map(c => [c.id, c.campus_name])
    );

    list.innerHTML = filtered.map(issue => `
        <div class="problem-item">
            <h4>${problemEscape(issue.title)}</h4>
            <p>Campus: ${problemEscape(campusMap[issue.campus_id] || "Campus")}</p>
            <p>Category: ${problemEscape(issue.category)}</p>
            <p>Priority: ${problemEscape(issue.priority)}</p>
            <p>Reported: ${problemDate(issue.created_at)}</p>

            <p>${problemEscape(issue.description || "")}</p>

            <label>Status</label>
            <select id="problem-status-${issue.id}">
                ${CAMPUS_PROBLEM_STATUSES.map(status => `
                    <option value="${status}"
                        ${issue.status === status ? "selected" : ""}>
                        ${problemStatusLabel(status)}
                    </option>
                `).join("")}
            </select>

            <label>Zonal Remarks</label>
            <textarea id="problem-remarks-${issue.id}"
                rows="2">${problemEscape(issue.zonal_remarks || "")}</textarea>

            <button type="button"
                onclick="updateCampusProblem('${issue.id}')">
                Save Update
            </button>

            ${issue.photo_path ? `
                <button type="button"
                    onclick="viewCampusProblemPhoto('${problemEscape(issue.photo_path)}')">
                    View Photo
                </button>
            ` : ""}
        </div>
    `).join("");
}

/* =====================================
   UPDATE STATUS AND REMARKS
===================================== */

async function updateCampusProblem(id) {
    const status = document.getElementById(`problem-status-${id}`).value;
    const remarks = document.getElementById(`problem-remarks-${id}`).value.trim();

    const { error } = await dbClient
        .from("campus_problems")
        .update({
            status,
            zonal_remarks: remarks,
            updated_at: new Date().toISOString()
        })
        .eq("id", id);

    if (error) {
        console.error(error);
        showToast("Unable to update problem");
        return;
    }

    showToast("Problem updated successfully");
    await loadCampusProblems();
}

/* =====================================
   VIEW PRIVATE PHOTO
===================================== */

async function viewCampusProblemPhoto(path) {
    const { data, error } = await dbClient.storage
        .from("campus-problem-photos")
        .createSignedUrl(path, 60);

    if (error || !data?.signedUrl) {
        console.error(error);
        showToast("Unable to open photo");
        return;
    }

    window.open(data.signedUrl, "_blank", "noopener");
}
function toggleStaffProfile() {
    const dropdown = document.getElementById("staffProfileDropdown");
    if (!dropdown) return;

    dropdown.classList.toggle("show");
    loadStaffProfileDetails();
}



async function loadStaffProfileDetails() {
    const p = currentProfile;
    if (!p) return;
    
    const editBtn = document.getElementById("editStaffProfileBtn");
    
    if (editBtn) {
        editBtn.style.display =
            p.role === "superadmin" ? "block" : "none";
    }
    
    const setText = (id, value) => {
        const el = document.getElementById(id);
        if (el) {
            el.textContent = value || "Not available";
        }
    };
    
    // PROFILE BASIC DETAILS
    setText("profileFullName", p.full_name);
    setText("profileEmployeeId", p.employee_code);
    setText("profileDesignation", p.department || p.role);
    setText("profilePhone", p.phone);
    
    // PROFILE PHOTO
    const avatar = document.getElementById("profileBigAvatar");
    
    if (avatar) {
        const initial = (p.full_name || "U")
            .charAt(0).toUpperCase();
        
        avatar.textContent = initial;
        avatar.classList.add("zot-profile-avatar");
        
        if (p.avatar_url) {
            const img = document.createElement("img");
            
            img.src = p.avatar_url;
            img.alt = "Profile photo";
            img.className = "zot-profile-avatar-img";
            
            img.onerror = () => {
                avatar.textContent = initial;
            };
            
            avatar.textContent = "";
            avatar.appendChild(img);
        }
        
        // SELF PHOTO UPLOAD BUTTON
        const allowedRoles = [
            "zonal",
            "assistant_zonal",
            "superadmin"
        ];
        
        if (allowedRoles.includes(
                (p.role || "").toLowerCase()
            )) {
            let uploadBtn = document.getElementById(
                "myProfilePhotoBtn"
            );
            
            let fileInput = document.getElementById(
                "myProfilePhotoInput"
            );
            
            if (!fileInput) {
                fileInput = document.createElement("input");
                fileInput.type = "file";
                fileInput.id = "myProfilePhotoInput";
                fileInput.accept = "image/jpeg,image/png,image/webp";
                fileInput.style.display = "none";
                
                fileInput.addEventListener("change", async function(event) {
                    const file = event.target.files[0];
                    
                    if (file) {
                        await uploadMyProfilePhoto(file);
                    }
                    
                    event.target.value = "";
                });
                
                avatar.parentElement.appendChild(fileInput);
            }
            
            if (!uploadBtn) {
                uploadBtn = document.createElement("button");
                uploadBtn.id = "myProfilePhotoBtn";
                uploadBtn.type = "button";
                uploadBtn.className = "btn btn-primary";
                uploadBtn.textContent = p.avatar_url ?
                    "Change My Photo" :
                    "Upload My Photo";
                
                uploadBtn.addEventListener("click", () => {
                    fileInput.click();
                });
                
                avatar.insertAdjacentElement(
                    "afterend",
                    uploadBtn
                );
            } else {
                uploadBtn.textContent = p.avatar_url ?
                    "Change My Photo" :
                    "Upload My Photo";
            }
        }
    }
    
    // AUTH EMAIL
    const { data: authData, error: authError } =
    await dbClient.auth.getUser();
    
    if (!authError) {
        setText("profileEmail", authData?.user?.email);
    }
    
    // CAMPUS DETAILS
const campus = campusesCache.find(
    c => c.id === p.campus_id
) || null;

setText("profileCampus", campus?.campus_name);

// ZONE DETAILS
let zone = null;

// 1. Campus-based zone
if (campus?.zone_id) {
    zone = zonesCache.find(
        z => z.id === campus.zone_id
    ) || null;
}

// 2. Direct zone assignment
if (!zone) {
    const assignment = zoneAssignmentsCache.find(
        a => a.user_id === p.id
    );
    
    if (assignment) {
        zone = zonesCache.find(
            z => z.id === assignment.zone_id
        ) || null;
    }
}

setText(
    "profileZone",
    zone?.zone_name || "Not available"
);

// CAMPUS ADDRESS
const address =
    campus?.address ||
    campus?.campus_address ||
    campus?.location ||
    campus?.address_line ||
    campus?.full_address;

setText("profileAddress", address);

    
    setText("profileAddress", address);
}
async function uploadMyProfilePhoto(file) {
    if (!currentProfile) return;

    const allowedRoles = [
        "zonal",
        "assistant_zonal",
        "superadmin"
    ];

    if (!allowedRoles.includes(
        (currentProfile.role || "").toLowerCase()
    )) {
        showToast("You are not allowed to upload a profile photo");
        return;
    }

    if (!file.type.startsWith("image/")) {
        showToast("Please select an image");
        return;
    }

    if (file.size > 2 * 1024 * 1024) {
        showToast("Photo must be below 2 MB");
        return;
    }

    const userId = currentProfile.id;
    const extension = file.name.split(".").pop().toLowerCase();
    const filePath = `${userId}/${Date.now()}.${extension}`;

    try {
        showToast("Uploading your photo...");

        const { error: uploadError } = await dbClient
            .storage
            .from("profile-photos")
            .upload(filePath, file, {
                cacheControl: "3600",
                upsert: false
            });

        if (uploadError) throw uploadError;

        const { data: urlData } = dbClient
            .storage
            .from("profile-photos")
            .getPublicUrl(filePath);

        const photoUrl = urlData.publicUrl;

        const { error: updateError } = await dbClient
            .from("profiles")
            .update({ avatar_url: photoUrl })
            .eq("id", userId);

        if (updateError) throw updateError;

        currentProfile.avatar_url = photoUrl;

        const person = profilesCache.find(
            profile => profile.id === userId
        );

        if (person) {
            person.avatar_url = photoUrl;
        }

        updateUserInterface();
        await loadStaffProfileDetails();

        showToast("Profile photo updated successfully");

    } catch (error) {
        console.error("Profile photo upload error:", error);
        showToast(error.message || "Photo upload failed");
    }
}
function openStaffProfileEditor() {
    if (currentProfile?.role !== "superadmin") {
        showToast("Super Admin access only");
        return;
    }

    const p = currentProfile;
    const campusOptions = (campusesCache || []).map(c => `
        <option value="${c.id}" ${c.id === p.campus_id ? "selected" : ""}>
            ${problemEscape(c.campus_name)}
        </option>
    `).join("");

    const old = document.getElementById("staffProfileEditModal");
    if (old) old.remove();

    document.body.insertAdjacentHTML("beforeend", `
        <div id="staffProfileEditModal"
             style="position:fixed; inset:0; background:#0008;
                    z-index:10000; display:flex; align-items:center;
                    justify-content:center; padding:16px;">

            <div style="background:white; width:100%; max-width:450px;
                        max-height:90vh; overflow:auto; padding:22px;
                        border-radius:18px; color:#172b45;">

                <h3>Edit Staff Details</h3>

                <label>Full Name</label>
                <input id="editProfileName" value="${problemEscape(p.full_name || "")}">

                <label>Employee Code</label>
                <input id="editProfileCode" value="${problemEscape(p.employee_code || "")}">

                <label>Designation / Department</label>
                <input id="editProfileDepartment" value="${problemEscape(p.department || "")}">

                <label>Phone</label>
                <input id="editProfilePhone" value="${problemEscape(p.phone || "")}">

                <label>Campus</label>
                <select id="editProfileCampus">
                    <option value="">Select Campus</option>
                    ${campusOptions}
                </select>

                <label style="display:flex; gap:8px; margin-top:15px;">
                    <input type="checkbox" id="editProfileActive"
                        ${p.is_active ? "checked" : ""}>
                    Account Active
                </label>

                <div style="display:flex; gap:10px; margin-top:20px;">
                    <button class="btn btn-primary"
                        onclick="saveStaffProfileDetails()">
                        Save Changes
                    </button>

                    <button class="btn btn-secondary"
                        onclick="document.getElementById('staffProfileEditModal').remove()">
                        Cancel
                    </button>
                </div>
            </div>
        </div>
    `);
}
async function saveStaffProfileDetails() {
    if (currentProfile?.role !== "superadmin") {
        showToast("Access denied");
        return;
    }

    const updates = {
        full_name: document.getElementById("editProfileName").value.trim(),
        employee_code: document.getElementById("editProfileCode").value.trim(),
        department: document.getElementById("editProfileDepartment").value.trim(),
        phone: document.getElementById("editProfilePhone").value.trim(),
        campus_id: document.getElementById("editProfileCampus").value || null,
        is_active: document.getElementById("editProfileActive").checked
    };

    if (!updates.full_name) {
        showToast("Full name is required");
        return;
    }

    const { error } = await dbClient
        .from("profiles")
        .update(updates)
        .eq("id", currentProfile.id);

    if (error) {
        console.error("Profile update error:", error);
        showToast("Update failed: " + error.message);
        return;
    }

    // Update local profile
    Object.assign(currentProfile, updates);

    document.getElementById("staffProfileEditModal")?.remove();

    await loadStaffProfileDetails();

    showToast("Staff details updated successfully!");
}

async function openStaffEditModal(staffId) {
    if (!canManageStaff()) {
    showToast("You don't have permission to edit staff", "error");
    return;
}

    const staff = profilesCache.find(p => p.id === staffId);

    if (!staff) {
        showToast("Staff record not found", "error");
        return;
    }

    const campusOptions = campusesCache.map(c => `
        <option value="${c.id}" ${c.id === staff.campus_id ? "selected" : ""}>
            ${escapeHTML(c.campus_name)}
        </option>
    `).join("");

    const oldModal = document.getElementById("staffEditModal");
    if (oldModal) oldModal.remove();

    document.body.insertAdjacentHTML("beforeend", `
        <div id="staffEditModal" class="modal-overlay">
            <div class="modal-card">
                <h2>Edit Staff Details</h2>

                <label>Full Name</label>
                <input id="editStaffName" value="${escapeHTML(staff.full_name || "")}">

                <label>Employee Code</label>
                <input id="editStaffCode" value="${escapeHTML(staff.employee_code || "")}">

                <label>Department / Designation</label>
                <input id="editStaffDepartment" value="${escapeHTML(staff.department || "")}">

                <label>Phone</label>
                <input id="editStaffPhone" value="${escapeHTML(staff.phone || "")}">

                <label>Campus</label>
                <select id="editStaffCampus">
                    <option value="">Select Campus</option>
                    ${campusOptions}
                </select>

                <label>
                    <input type="checkbox" id="editStaffActive"
                        ${staff.is_active ? "checked" : ""}>
                    Active Account
                </label>

                <div class="modal-actions">
                    <button class="btn btn-primary" style="background:#1769e8;color:white;border:0;border-radius:12px;padding:14px 20px;font-weight:bold;width:100%;"
                        onclick="saveStaffEdit('${staff.id}')">
                        Save Changes
                    </button>

             <button class="btn btn-secondary" style="background:#e8edf5;color:#24364f;border:1px solid #d5deea;border-radius:12px;padding:14px 20px;font-weight:bold;width:100%;"
                        onclick="document.getElementById('staffEditModal').remove()">
                        Cancel
                    </button>
                </div>
            </div>
        </div>
    `);
}


async function saveStaffEdit(staffId) {
    if (!canManageStaff()) {
    showToast("Permission denied", "error");
    return;
}

    const updates = {
        full_name: $("editStaffName").value.trim(),
        employee_code: $("editStaffCode").value.trim(),
        department: $("editStaffDepartment").value.trim(),
        phone: $("editStaffPhone").value.trim(),
        campus_id: $("editStaffCampus").value || null,
        is_active: $("editStaffActive").checked
    };

    if (!updates.full_name) {
        showToast("Enter staff name", "error");
        return;
    }

    const { error } = await dbClient
        .from("profiles")
        .update(updates)
        .eq("id", staffId)
        .eq("role", "staff");

    if (error) {
        console.error(error);
        showToast(error.message, "error");
        return;
    }

    showToast("Staff details updated successfully");

    document.getElementById("staffEditModal")?.remove();

    await renderStaffManagement();
}



async function renderLeaves() {
    const role = currentProfile?.role;
    const isStaffUser = role === "staff";

    const page = $("pageContent");
    if (!page) return;

    const name = currentProfile?.full_name || "";
    const code = currentProfile?.employee_code || "";
    const campus =
    campusesCache?.find(c => c.id === currentProfile?.campus_id)?.campus_name ||
    currentProfile?.campus_name ||
    "Not Available";
    page.innerHTML = `
      <div class="leave-dashboard">

        <div class="leave-header">
          <div>
            <h2>Leave Management</h2>
            <p>Manage leave applications and track approval status.</p>
          </div>
          <div class="leave-highlight">ZOT • LEAVES</div>
        </div>

        ${isStaffUser ? `
        <div class="leave-card">
          <h3>New Leave Application</h3>

<div class="leave-staff-info">

  <div class="leave-info-box">
    <div class="leave-info-icon">👤</div>
    <div>
      <small>STAFF NAME</small>
      <strong>${escapeHTML(name || "Not Available")}</strong>
    </div>
  </div>

  <div class="leave-info-box">
    <div class="leave-info-icon">🪪</div>
    <div>
      <small>EMPLOYEE CODE</small>
      <strong>${escapeHTML(code || "Not Available")}</strong>
    </div>
  </div>

  <div class="leave-info-box">
    <div class="leave-info-icon">🏫</div>
    <div>
      <small>CAMPUS</small>
      <strong>${escapeHTML(campus || "Not Available")}</strong>
    </div>
  </div>

</div>

          <form id="leaveApplicationForm">
            <div class="leave-form-grid">


<div class="leave-field leave-type-section">
  <label>Select Leave Type</label>

  <div class="leave-type-grid">

    <button type="button" class="leave-type-option" data-leave="Casual Leave">
      <span>🌴</span>
      <strong>Casual Leave</strong>
    </button>

    <button type="button" class="leave-type-option" data-leave="Sick Leave">
      <span>🩺</span>
      <strong>Sick Leave</strong>
    </button>

    <button type="button" class="leave-type-option" data-leave="Personal Leave">
      <span>👤</span>
      <strong>Personal Leave</strong>
    </button>

    <button type="button" class="leave-type-option" data-leave="Emergency Leave">
      <span>🚨</span>
      <strong>Emergency Leave</strong>
    </button>

    <button type="button" class="leave-type-option" data-leave="Other">
      <span>📌</span>
      <strong>Other</strong>
    </button>

  </div>

  <input type="hidden" id="leaveType" required>
</div>


              <div class="leave-field">
                <label>From Date</label>
                <input type="date" id="leaveStart" required>
              </div>

              <div class="leave-field">
                <label>To Date</label>
                <input type="date" id="leaveEnd" required>
              </div>

              <div class="leave-field">
                <label>Total Leave Days</label>
                <input id="leaveDaysDisplay" value="0 Days" disabled>
              </div>

            </div>

            <div class="leave-field leave-reason-field">
              <label>Reason for Leave</label>
              <textarea id="leaveReason" rows="3"
                required maxlength="500"
                placeholder="Enter reason for leave..."></textarea>
            </div>

            <button type="submit" class="leave-submit-btn">
              Submit Leave Application
            </button>
          </form>
        </div>
        ` : ""}

        <div class="leave-card">
          <div class="leave-record-heading">
            <div>
              <h3>${isStaffUser ? "My Leave History" : "Staff Leave Records"}</h3>
              <p>${isStaffUser ? "Track your leave applications." : "Review and manage staff leave applications."}</p>
            </div>

            ${!isStaffUser ? `
              <button class="leave-export-btn" onclick="exportLeaveExcel()">
                Export Excel
              </button>
            ` : ""}
          </div>

          <div id="leaveRecords" class="leave-table-wrap">
            Loading records...
          </div>
        </div>

      </div>
    `;

    const start = $("leaveStart");
    const end = $("leaveEnd");
    const display = $("leaveDaysDisplay");

    function calculateLeaveDays() {
        if (!start?.value || !end?.value) {
            if (display) display.value = "0 Days";
            return;
        }

        const from = new Date(start.value + "T00:00:00");
        const to = new Date(end.value + "T00:00:00");
        const days = Math.round((to - from) / 86400000) + 1;

        if (display) {
            display.value = days > 0 ? days + " Days" : "Invalid Dates";
        }
    }

    start?.addEventListener("change", calculateLeaveDays);
    end?.addEventListener("change", calculateLeaveDays);

    $("leaveApplicationForm")
      ?.addEventListener("submit", submitLeaveApplication);
document.querySelectorAll(".leave-type-option").forEach(button => {
    button.addEventListener("click", () => {
        document.querySelectorAll(".leave-type-option")
            .forEach(item => item.classList.remove("selected"));

        button.classList.add("selected");
        $("leaveType").value = button.dataset.leave;
    });
});
    showDataLoader();
    
    try {
        await loadLeaveRecords();
    } finally {
        hideDataLoader();
    }
    
}

async function submitLeaveApplication(event) {
    event.preventDefault();

    const start = $("leaveStart").value;
    const end = $("leaveEnd").value;

    const from = new Date(start + "T00:00:00");
    const to = new Date(end + "T00:00:00");
    const totalDays = Math.round((to - from) / 86400000) + 1;

    if (totalDays < 1) {
      showToast("Please select valid leave dates", "error");
      return;
    }

    const { error } = await dbClient.from("staff_leaves").insert({
      staff_id: currentProfile.id,
      campus_id: currentProfile.campus_id,
      leave_type: $("leaveType").value,
      start_date: start,
      end_date: end,
      total_days: totalDays,
      reason: $("leaveReason").value.trim(),
      status: "pending"
    });

    if (error) {
      console.error(error);
      showToast(error.message, "error");
      return;
    }

    showToast("Leave application submitted successfully");
    await renderLeaves();
}


async function loadLeaveRecords() {
    const role = currentProfile?.role;
    const isStaff = role === "staff";

    let query = dbClient.from("staff_leaves")
      .select(`
        *,
        profiles:staff_id(full_name, employee_code),
        campuses:campus_id(campus_name, zone_id)
      `)
      .order("created_at", { ascending: false });

    if (isStaff) {
      query = query.eq("staff_id", currentProfile.id);
    }

    const { data, error } = await query;

    const container = document.getElementById("leaveRecords");
    if (!container) return;

    if (error) {
      console.error(error);
      container.textContent = "Unable to load leave records: " + error.message;
      return;
    }

    window.leaveRecordsCache = data || [];

    if (!data?.length) {
      container.innerHTML = `
        <div style="text-align:center;padding:30px;opacity:.7">
          <div style="font-size:32px;margin-bottom:8px">📋</div>
          <strong>No Leave Records Found</strong>
          <p style="margin:6px 0 0">Leave applications will appear here.</p>
        </div>
      `;
      return;
    }

    const statusBadge = status => {
      const colors = {
        pending: "#D97706",
        approved: "#16A34A",
        rejected: "#DC2626"
      };

      const color = colors[status] || "#64748B";

      return `
        <span style="
          display:inline-block;
          padding:6px 12px;
          border-radius:20px;
          background:${color}18;
          color:${color};
          font-size:12px;
          font-weight:700;
          text-transform:capitalize;
        ">${escapeHTML(status || "pending")}</span>
      `;
    };

    container.innerHTML = `
      <div class="leave-table-wrap">
        <table class="leave-table">
          <thead>
            <tr>
              ${isStaff ? "" : "<th>Staff Details</th>"}
              <th>Leave Type</th>
              <th>Leave Dates</th>
              <th>Days</th>
              <th>Reason</th>
              <th>Status</th>
              <th>Approval Remarks</th>
              ${isStaff ? "" : "<th>Action</th>"}
            </tr>
          </thead>

          <tbody>
            ${data.map(item => `
              <tr>
                ${isStaff ? "" : `
                  <td>
                    <strong>${escapeHTML(item.profiles?.full_name || "Staff")}</strong>
                    <div style="font-size:12px;opacity:.65;margin-top:4px">
                      ${escapeHTML(item.profiles?.employee_code || "-")}
                    </div>
                    <div style="font-size:12px;opacity:.65">
                      ${escapeHTML(item.campuses?.campus_name || "-")}
                    </div>
                  </td>
                `}

                <td>${escapeHTML(item.leave_type || "-")}</td>

                <td>
                  <div>${escapeHTML(item.start_date || "-")}</div>
                  <div style="font-size:12px;opacity:.65;margin-top:4px">
                    To ${escapeHTML(item.end_date || "-")}
                  </div>
                </td>

                <td><strong>${Number(item.total_days) || 0}</strong></td>

                <td style="min-width:160px;white-space:normal">
                  ${escapeHTML(item.reason || "-")}
                </td>

                <td>${statusBadge(item.status)}</td>

                <td style="min-width:140px;white-space:normal">
                  ${escapeHTML(item.approval_remarks || "-")}
                </td>

                ${isStaff ? "" : `
                  <td>
                    ${item.status === "pending" ? `
                      <div style="display:flex;gap:7px;flex-wrap:wrap">
                        <button class="leave-approve-btn"
                          onclick="reviewLeave('${item.id}','approved')">
                          Approve
                        </button>

                        <button class="leave-reject-btn"
                          onclick="reviewLeave('${item.id}','rejected')">
                          Reject
                        </button>
                      </div>
                    ` : `
                      <span style="font-size:12px;opacity:.6">
                        Reviewed
                      </span>
                    `}
                  </td>
                `}
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
}

async function reviewLeave(leaveId, status) {
    if (!["superadmin", "zonal", "assistant_zonal"].includes(currentProfile?.role)) {
      showToast("Permission denied", "error");
      return;
    }

    const remarks = prompt("Enter approval remarks:");
    if (remarks === null) return;

    const { error } = await dbClient.from("staff_leaves")
      .update({
        status,
        approval_remarks: remarks.trim(),
        approved_by: currentProfile.id,
        approved_at: new Date().toISOString()
      })
      .eq("id", leaveId)
      .eq("status", "pending");

    if (error) {
      showToast(error.message, "error");
      return;
    }

    showToast("Leave " + status);
    await loadLeaveRecords();
}

async function exportLeaveExcel() {
    if (!["superadmin", "zonal", "assistant_zonal"].includes(currentProfile?.role)) {
      showToast("Permission denied", "error");
      return;
    }

    const records = window.leaveRecordsCache || [];
    if (!records.length) {
      showToast("No leave records to export", "error");
      return;
    }

    if (typeof XLSX === "undefined") {
      showToast("Excel library not loaded", "error");
      return;
    }

    const rows = records.map((item, index) => ({
      "S.No": index + 1,
      "Staff Name": item.profiles?.full_name || "",
      "Employee Code": item.profiles?.employee_code || "",
      "Campus": item.campuses?.campus_name || "",
      "Leave Type": item.leave_type,
      "From Date": item.start_date,
      "To Date": item.end_date,
      "Total Days": item.total_days,
      "Reason": item.reason,
      "Status": item.status,
      "Approval Remarks": item.approval_remarks || ""
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Leave Records");
    XLSX.writeFile(workbook, "ZOT_Leave_Records.xlsx");
}
// TASK MANAGEMENT SIDEBAR BUTTON

function addZotTaskNavigation() {
    const leavesButton = document.querySelector('[data-page="leaves"]');

    if (!leavesButton) return false;

    if (document.querySelector('[data-page="tasks"]')) {
        return true;
    }

    const taskButton = document.createElement("button");

    taskButton.type = "button";
    taskButton.className = "nav-item";
    taskButton.setAttribute("data-page", "tasks");

    taskButton.innerHTML = `
        <span class="nav-icon">📋</span>
        <span>Task Management</span>
    `;

    taskButton.addEventListener("click", function () {
        goTo("tasks");
    });

    leavesButton.insertAdjacentElement("afterend", taskButton);

    return true;
}

// Run after HTML is ready
if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        addZotTaskNavigation
    );
} else {
    addZotTaskNavigation();
}

// Also retry if sidebar is rendered later
const zotNavObserver = new MutationObserver(() => {
    if (addZotTaskNavigation()) {
        zotNavObserver.disconnect();
    }
});

zotNavObserver.observe(document.body, {
    childList: true,
    subtree: true
});


// ============================================
// ZOT TASK MANAGEMENT - VERSION 1
// Task Creation + Campus Assignment + Task List
// ============================================

function zotTaskEscape(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

// Get campuses accessible to current user
function getZotTaskCampuses() {
    if (isSuperAdmin()) {
        return campusesCache || [];
    }

    if (isZonal()) {
        const myZoneIds = (zoneAssignmentsCache || [])
            .filter(item => item.user_id === currentProfile.id)
            .map(item => item.zone_id);

        return (campusesCache || []).filter(campus =>
            myZoneIds.includes(campus.zone_id)
        );
    }

    if (isStaff()) {
        return (campusesCache || []).filter(campus =>
            campus.id === currentProfile.campus_id
        );
    }

    return [];
}


// Render Task Management Page

async function renderTasks() {
    const content = $("pageContent");
    if (!content) return;

    const canCreate = isSuperAdmin() || isZonal();
    const availableCampuses = getZotTaskCampuses();

    content.innerHTML = `
        <div class="zot-task-page">

            <div class="zot-task-banner">
                <div class="zot-task-eyebrow">ZONAL OPERATIONS TRACKER</div>
                <h2>Task Management</h2>
                <p>Assign instructions and monitor campus progress.</p>
            </div>

            ${canCreate ? `
            <section class="zot-task-form-card">
                <h3>+ Create New Task</h3>

                <form id="zotTaskForm"
                    onsubmit="createZotTask(event)"
                    class="zot-task-form">

                    <div class="zot-task-field">
                        <label for="zotTaskTitle">Task Title</label>
                        <input id="zotTaskTitle" type="text"
                            required maxlength="150"
                            placeholder="Enter task title">
                    </div>

                    <div class="zot-task-field">
                        <label for="zotTaskDescription">Description</label>
                        <textarea id="zotTaskDescription" rows="3"
                            placeholder="Enter task instructions"></textarea>
                    </div>

                    <div class="zot-task-form-row">
                        <div class="zot-task-field">
                            <label for="zotTaskDeadline">Deadline</label>
                            <input id="zotTaskDeadline" type="date" required>
                        </div>

                        <div class="zot-task-field">
                            <label for="zotTaskPriority">Priority</label>
                            <select id="zotTaskPriority">
                                <option value="Low">Low</option>
                                <option value="Medium" selected>Medium</option>
                                <option value="High">High</option>
                            </select>
                        </div>
                    </div>

                    <div class="zot-task-field">
                        <label>Assign Campuses</label>

                        <label class="zot-task-select-all">
                            <input type="checkbox"
                                id="zotSelectAllCampuses"
                                onchange="toggleZotAllCampuses(this)">
                            <strong>Select All Available Campuses</strong>
                        </label>

                        <div id="zotTaskCampusList" class="zot-task-campus-list">
                            ${availableCampuses.map(campus => `
                                <label class="zot-task-campus-option">
                                    <input type="checkbox"
                                        class="zot-task-campus"
                                        value="${zotTaskEscape(campus.id)}">
                                    <span>${zotTaskEscape(campus.campus_name)}</span>
                                </label>
                            `).join("")}

                            ${availableCampuses.length === 0 ? `
                                <p class="zot-task-no-campus">
                                    No accessible campuses found. Check your campus/zone assignments.
                                </p>
                            ` : ""}
                        </div>
                    </div>

                    <button type="submit"
                        class="zot-task-submit"
                        ${availableCampuses.length === 0 ? "disabled" : ""}>
                        Create & Assign Task
                    </button>
                </form>
            </section>
            ` : ""}

            <section class="zot-task-assigned-card">

                <div class="zot-task-assigned-heading">
                    <h3>Assigned Tasks</h3>
                    <button type="button" onclick="renderTasks()"
                        class="zot-task-refresh">
                        ↻ Refresh
                    </button>
                </div>

                <div class="zot-task-date-filters">
                    <div class="zot-task-field">
                        <label for="zotTaskFromDate">From Date</label>
                        <input type="date" id="zotTaskFromDate">
                    </div>

                    <div class="zot-task-field">
                        <label for="zotTaskToDate">To Date</label>
                        <input type="date" id="zotTaskToDate">
                    </div>
                </div>

                <div class="zot-task-filter-buttons">
                    <button type="button" onclick="filterZotTasksByDate()">
                        Filter
                    </button>
                    <button type="button" onclick="clearZotTaskDateFilter()">
                        Clear
                    </button>
                </div>

                <div id="zotTaskList" class="zot-task-list">
                    Loading tasks...
                </div>

            </section>
        </div>
    `;

    // Set minimum deadline to today's local date
    const dateInput = $("zotTaskDeadline");

    if (dateInput) {
        const now = new Date();
        const localDate = [
            now.getFullYear(),
            String(now.getMonth() + 1).padStart(2, "0"),
            String(now.getDate()).padStart(2, "0")
        ].join("-");

        dateInput.min = localDate;
    }

    await loadZotTasks();
}


// Select / Deselect all campuses
function toggleZotAllCampuses(masterCheckbox) {
    document.querySelectorAll(".zot-task-campus")
        .forEach(checkbox => {
            checkbox.checked = masterCheckbox.checked;
        });
}


// Create and assign task
async function createZotTask(event) {
    event.preventDefault();

    if (!isSuperAdmin() && !isZonal()) {
        showToast("You don't have permission to create tasks");
        return;
    }

    const title = $("zotTaskTitle").value.trim();
    const description = $("zotTaskDescription").value.trim();
    const deadline = $("zotTaskDeadline").value;
    const priority = $("zotTaskPriority").value;

    const selectedCampuses = Array.from(
        document.querySelectorAll(".zot-task-campus:checked")
    ).map(input => input.value);

    if (!title || !deadline) {
        showToast("Please enter task title and deadline");
        return;
    }

    if (selectedCampuses.length === 0) {
        showToast("Please select at least one campus");
        return;
    }

    const allowedIds = new Set(
        getZotTaskCampuses().map(campus => campus.id)
    );

    if (!selectedCampuses.every(id => allowedIds.has(id))) {
        showToast("Invalid campus selection");
        return;
    }

    const submitButton = event.submitter;
    if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "Creating Task...";
    }

    try {
        // Create main task
        const { data: task, error: taskError } = await dbClient
            .from("tasks")
            .insert({
                title,
                description,
                deadline,
                priority,
                created_by: currentProfile.id
            })
            .select()
            .single();

        if (taskError) throw taskError;

        // Create campus assignments
        const assignments = selectedCampuses.map(campusId => ({
            task_id: task.id,
            campus_id: campusId
        }));

        const { error: assignmentError } = await dbClient
            .from("task_assignments")
            .insert(assignments);

        if (assignmentError) {
            console.error("Task assignment error:", assignmentError);
            showToast("Task created, but campus assignment failed. Contact administrator.");
        } else {
            showToast("Task created and assigned successfully!");
        }

        await renderTasks();

    } catch (error) {
        console.error("Task creation error:", error);
        showToast(error.message || "Unable to create task");
    } finally {
        if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = "Create & Assign Task";
        }
    }
}


// Load assigned tasks

async function loadZotTasks(fromDate, toDate) {
    const list = $("zotTaskList");
    if (!list) return;

  
    try {
        // Read selected dates when normal page refresh happens
        if (fromDate === undefined) {
            fromDate = $("zotTaskFromDate")?.value || "";
        }

        if (toDate === undefined) {
            toDate = $("zotTaskToDate")?.value || "";
        }

        if (fromDate && toDate && fromDate > toDate) {
            showToast("From Date cannot be after To Date");
            return;
        }

        let query = dbClient
            .from("task_assignments")
            .select(`
                *,
                tasks!inner (
                    id,
                    title,
                    description,
                    deadline,
                    priority,
                    created_at
                ),
                campuses!inner (
                    campus_name
                )
            `);

        // Apply inclusive date range on task creation date
        

        const { data, error } = await query.order(
            "updated_at",
            { ascending: false }
        );

        if (error) throw error;
const filteredData = (data || []).filter(item => {
    const createdAt = item.tasks?.created_at;

    if (!createdAt) return false;

    const date = new Date(createdAt);

    const createdDate =
        date.getFullYear() + "-" +
        String(date.getMonth() + 1).padStart(2, "0") + "-" +
        String(date.getDate()).padStart(2, "0");

    if (fromDate && createdDate < fromDate) return false;
    if (toDate && createdDate > toDate) return false;

    return true;
});
        if (filteredData.length === 0) {
            list.innerHTML = `
                <div style="text-align:center;padding:25px;color:#64748b;">
                    No tasks found for the selected dates.
                </div>
            `;
            return;
        }

        list.innerHTML = filteredData.map(item => {
            const task = item.tasks;
            const campus = item.campuses;
            const status = item.status || "Pending";

            const statusColors = {
                "Pending": "#64748b",
                "In Progress": "#2563eb",
                "Awaiting Review": "#d97706",
                "Completed": "#16a34a",
                "Rework Required": "#dc2626"
            };

            const overdue =
                task.deadline < new Date().toISOString().slice(0, 10) &&
                status !== "Completed";

            const createdDate = task.created_at
                ? new Date(task.created_at).toLocaleDateString("en-IN")
                : "—";

            return `
                <div style="
                    padding:15px;margin-bottom:12px;
                    border:1px solid #dce4ef;border-radius:12px;
                    background:#fff;
                ">
                    <div style="display:flex;justify-content:space-between;
                        gap:10px;flex-wrap:wrap;">

                        <strong style="color:#102b50;">
                            ${zotTaskEscape(task.title)}
                        </strong>

                        <span style="
                            color:${statusColors[status] || "#64748b"};
                            font-size:12px;font-weight:700;">
                            ${zotTaskEscape(status)}
                        </span>
                    </div>

                    <p style="font-size:13px;color:#64748b;margin:9px 0;">
                        Campus: <strong>${zotTaskEscape(campus.campus_name)}</strong>
                    </p>

                    <p style="font-size:13px;margin:6px 0;">
                        ${zotTaskEscape(task.description || "No description")}
                    </p>

                    <div style="display:flex;gap:14px;flex-wrap:wrap;
                        font-size:12px;margin-top:12px;color:#475569;">

                        <span>Created: <strong>${zotTaskEscape(createdDate)}</strong></span>

                        <span>Priority: <strong>${zotTaskEscape(task.priority || "—")}</strong></span>

                        <span>
                            Deadline:
                            <strong>${zotTaskEscape(task.deadline || "—")}</strong>
                        </span>

                        ${overdue ? `
                            <strong style="color:#dc2626;">OVERDUE</strong>
                        ` : ""}
                    </div>

                    ${item.staff_remarks ? `
                        <p style="font-size:12px;color:#475569;">
                            Staff remarks: ${zotTaskEscape(item.staff_remarks)}
                        </p>
                    ` : ""}

                    ${item.review_remarks ? `
                        <p style="font-size:12px;color:#475569;">
                            Review remarks: ${zotTaskEscape(item.review_remarks)}
                        </p>
                    ` : ""}
                </div>
            `;
        }).join("");

    } catch (error) {
        console.error("Task loading error:", error);

        list.innerHTML = `
            <p style="color:#dc2626;">
                Unable to load tasks. Please refresh and try again.
            </p>
        `;
    }
}

function filterZotTasksByDate() {
    const from = $("zotTaskFromDate")?.value || "";
    const to = $("zotTaskToDate")?.value || "";

    if (!from && !to) {
        showToast("Please select at least one date");
        return;
    }

    if (from && to && from > to) {
        showToast("From Date cannot be after To Date");
        return;
    }

    loadZotTasks(from, to);
}

function clearZotTaskDateFilter() {
    if ($("zotTaskFromDate")) {
        $("zotTaskFromDate").value = "";
    }

    if ($("zotTaskToDate")) {
        $("zotTaskToDate").value = "";
    }

    loadZotTasks("", "");
}

document.addEventListener("DOMContentLoaded", function () {
    const leaves = document.querySelector('[data-page="leaves"]');

    if (!leaves) {
        console.log("LEAVES BUTTON NOT FOUND");
        return;
    }

    const btn = document.createElement("button");
    btn.className = "nav-item";
    btn.setAttribute("data-page", "tasks");
    btn.innerHTML = `
        <span class="nav-icon">📋</span>
        <span>Task Management</span>
    `;

    btn.onclick = () => goTo("tasks");

    leaves.parentNode.insertBefore(btn, leaves.nextSibling);

    console.log("TASK BUTTON ADDED");
});
console.log("ZOT TASK SCRIPT LOADED");
console.log(
    "LEAVES BUTTON:",
    document.querySelector('[data-page="leaves"]')
);

console.log(
    "TASK BUTTON:",
    document.querySelector('[data-page="tasks"]')
);
function fixZotTaskButtonVisibility() {
    const btn = document.querySelector('[data-page="tasks"]');

    if (!btn) return;

    btn.style.setProperty("display", "flex", "important");
    btn.style.setProperty("visibility", "visible", "important");
    btn.style.setProperty("opacity", "1", "important");
}

fixZotTaskButtonVisibility();

const taskVisibilityObserver = new MutationObserver(() => {
    fixZotTaskButtonVisibility();
});

taskVisibilityObserver.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["style", "class"]
});

// ============================================
// ZOT TASK MANAGEMENT - STAFF RESPONSE & REVIEW
// ============================================

// Staff / Reviewer task actions
async function zotTaskResponse(assignmentId, action) {
    const staffMode = isStaff();
    const reviewerMode = isSuperAdmin() || isZonal();

    if (!staffMode && !reviewerMode) {
        showToast("You don't have permission");
        return;
    }

    const remarksInput = document.getElementById(
        staffMode
            ? "zotStaffRemarks-" + assignmentId
            : "zotReviewRemarks-" + assignmentId
    );

    const remarks = remarksInput
        ? remarksInput.value.trim()
        : "";

    let updateData = {};

    // STAFF ACTIONS
    if (staffMode) {
        if (action === "start") {
            updateData = {
                status: "In Progress",
                updated_at: new Date().toISOString()
            };
        }

        else if (action === "save") {
            updateData = {
                status: "In Progress",
                staff_remarks: remarks,
                updated_at: new Date().toISOString()
            };
        }

        else if (action === "submit") {
            if (!remarks) {
                showToast("Please enter your remarks");
                return;
            }

            updateData = {
                status: "Awaiting Review",
                staff_remarks: remarks,
                updated_at: new Date().toISOString()
            };
        }

        else {
            showToast("Invalid staff action");
            return;
        }
    }

    // ZONAL / ASSISTANT / SUPERADMIN REVIEW ACTIONS
    if (reviewerMode) {
        if (action === "approve") {
            updateData = {
                status: "Completed",
                review_remarks: remarks,
                updated_at: new Date().toISOString()
            };
        }

        else if (action === "rework") {
            if (!remarks) {
                showToast("Please enter the rework remarks");
                return;
            }

            updateData = {
                status: "Rework Required",
                review_remarks: remarks,
                updated_at: new Date().toISOString()
            };
        }

        else {
            showToast("Invalid review action");
            return;
        }
    }

    try {
        const { data, error } = await dbClient
            .from("task_assignments")
            .update(updateData)
            .eq("id", assignmentId)
            .select("id")
            .single();

        if (error) throw error;

        if (!data) {
            throw new Error("Task update was not confirmed");
        }

        showToast(
            action === "approve"
                ? "Task approved successfully"
                : action === "rework"
                    ? "Rework requested"
                    : action === "submit"
                        ? "Task submitted for review"
                        : action === "save"
                            ? "Progress saved"
                            : "Task started"
        );

        await loadZotTasks();

    } catch (error) {
        console.error("Task response error:", error);
        showToast(error.message || "Unable to update task");
    }
}


// OVERRIDE TASK LIST WITH STAFF & REVIEW CONTROLS

async function loadZotTasks(fromDate = "", toDate = "") {
    const list = $("zotTaskList");
    if (!list) return;

    try {
        const { data, error } = await dbClient
            .from("task_assignments")
            .select(`
                *,
                tasks!inner (
                    id,
                    title,
                    description,
                    deadline,
                    priority,
                    created_at
                ),
                campuses!inner (
                    campus_name
                )
            `)
            .order("updated_at", { ascending: false });

        if (error) throw error;

        const filteredData = (data || []).filter(item => {
            const createdAt = item.tasks?.created_at;
            if (!createdAt) return false;

            // India local calendar date
            const createdDate = new Date(createdAt)
                .toLocaleDateString("en-CA", {
                    timeZone: "Asia/Kolkata"
                });

            if (fromDate && createdDate < fromDate) return false;
            if (toDate && createdDate > toDate) return false;

            return true;
        });

        if (filteredData.length === 0) {
            list.innerHTML = `
                <div style="text-align:center;padding:25px;color:#64748b;">
                    No tasks found for the selected dates.
                </div>
            `;
            return;
        }

        list.innerHTML = filteredData.map(item => {
            const task = item.tasks;
            const campus = item.campuses;
            const status = item.status || "Pending";

            const statusColors = {
                "Pending": "#64748b",
                "In Progress": "#2563eb",
                "Awaiting Review": "#d97706",
                "Completed": "#16a34a",
                "Rework Required": "#dc2626"
            };

            const overdue =
                task.deadline &&
                task.deadline < new Date().toISOString().slice(0, 10) &&
                status !== "Completed";

            const createdDate = new Date(task.created_at)
                .toLocaleDateString("en-IN", {
                    timeZone: "Asia/Kolkata"
                });

            return `
                <div style="
                    padding:15px;margin-bottom:12px;
                    border:1px solid #dce4ef;border-radius:12px;
                    background:#fff;
                ">
                    <div style="display:flex;justify-content:space-between;
                        gap:10px;flex-wrap:wrap;">

                        <strong style="color:#102b50;">
                            ${zotTaskEscape(task.title)}
                        </strong>

                        <span style="
                            color:${statusColors[status] || "#64748b"};
                            font-size:12px;font-weight:700;">
                            ${zotTaskEscape(status)}
                        </span>
                    </div>

                    <p style="font-size:13px;color:#64748b;margin:9px 0;">
                        Campus: <strong>${zotTaskEscape(campus.campus_name)}</strong>
                    </p>

                    <p style="font-size:13px;margin:6px 0;">
                        ${zotTaskEscape(task.description || "No description")}
                    </p>

                    <div style="display:flex;gap:14px;flex-wrap:wrap;
                        font-size:12px;margin-top:12px;color:#475569;">

                        <span>Created: <strong>${createdDate}</strong></span>
                        <span>Priority: <strong>${zotTaskEscape(task.priority || "—")}</strong></span>
                        <span>Deadline: <strong>${zotTaskEscape(task.deadline || "—")}</strong></span>

                        ${overdue ? `
                            <strong style="color:#dc2626;">OVERDUE</strong>
                        ` : ""}
                    </div>

                    ${item.staff_remarks ? `
                        <p style="font-size:12px;color:#475569;">
                            Staff remarks: ${zotTaskEscape(item.staff_remarks)}
                        </p>
                    ` : ""}

                    ${item.review_remarks ? `
                        <p style="font-size:12px;color:#475569;">
                            Review remarks: ${zotTaskEscape(item.review_remarks)}
                        </p>
                    ` : ""}
                </div>
            `;
        }).join("");

    } catch (error) {
        console.error("Task loading error:", error);

        list.innerHTML = `
            <p style="color:#dc2626;">
                Unable to load tasks. Please refresh and try again.
            </p>
        `;
    }
}

function filterZotTasksByDate() {
    const from = $("zotTaskFromDate").value;
    const to = $("zotTaskToDate").value;

    if (from && to && from > to) {
        showToast("From Date cannot be after To Date");
        return;
    }

    loadZotTasks(from, to);
}

function clearZotTaskDateFilter() {
    $("zotTaskFromDate").value = "";
    $("zotTaskToDate").value = "";
    loadZotTasks();
}

async function loadDashboardTaskSummary() {
    const oldSection = document.getElementById("zotDashboardTaskSummary");

    if (oldSection) oldSection.remove();

    const { data, error } = await dbClient
        .from("task_assignments")
        .select("id, status");

    if (error) {
        console.error("Dashboard task summary error:", error);
        return;
    }

    const tasks = data || [];

    const total = tasks.length;
    const pending = tasks.filter(t =>
        ["pending", "rework required"].includes(
            (t.status || "").toLowerCase()
        )
    ).length;

    const inProgress = tasks.filter(t =>
        (t.status || "").toLowerCase() === "in progress"
    ).length;

    const awaiting = tasks.filter(t =>
        (t.status || "").toLowerCase() === "awaiting review"
    ).length;

    const completed = tasks.filter(t =>
        (t.status || "").toLowerCase() === "completed"
    ).length;

    const section = document.createElement("section");

    section.id = "zotDashboardTaskSummary";
    section.className = "zot-section";

    section.innerHTML = `
        <div class="zot-section-heading">
            <div>
                <h2>Task Management Overview</h2>
                <p>Campus task progress and completion status</p>
            </div>

            <button
                type="button"
                class="zot-view-all"
                onclick="goTo('tasks')"
            >
                View Tasks →
            </button>
        </div>

        <div class="zot-kpi-grid">

            <article class="zot-kpi-card zot-blue">
                <div class="zot-kpi-top">
                    <span>Total Tasks</span>
                    <div class="zot-kpi-icon">📋</div>
                </div>
                <h3>${total}</h3>
                <div class="zot-kpi-bottom">
                    <span>All assigned tasks</span>
                </div>
            </article>

            <article class="zot-kpi-card zot-orange">
                <div class="zot-kpi-top">
                    <span>Pending</span>
                    <div class="zot-kpi-icon">⏳</div>
                </div>
                <h3>${pending}</h3>
                <div class="zot-kpi-bottom">
                    <span>Yet to start / rework</span>
                </div>
            </article>

            <article class="zot-kpi-card zot-purple">
                <div class="zot-kpi-top">
                    <span>In Progress</span>
                    <div class="zot-kpi-icon">⚙️</div>
                </div>
                <h3>${inProgress}</h3>
                <div class="zot-kpi-bottom">
                    <span>Work in progress</span>
                </div>
            </article>

            <article class="zot-kpi-card zot-orange">
                <div class="zot-kpi-top">
                    <span>Awaiting Review</span>
                    <div class="zot-kpi-icon">🔍</div>
                </div>
                <h3>${awaiting}</h3>
                <div class="zot-kpi-bottom">
                    <span>Submitted for review</span>
                </div>
            </article>

            <article class="zot-kpi-card zot-green">
                <div class="zot-kpi-top">
                    <span>Completed</span>
                    <div class="zot-kpi-icon">✅</div>
                </div>
                <h3>${completed}</h3>
                <div class="zot-kpi-bottom">
                    <span>Successfully completed</span>
                </div>
            </article>

        </div>
    `;

    const pendingSection = document
        .querySelector(".zot-pending-tasks")
        ?.closest(".zot-section");

    if (pendingSection) {
        pendingSection.insertAdjacentElement("afterend", section);
    }
}
