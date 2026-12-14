/**
 * Climate Solutions — backend (Express + MongoDB), all in one file.
 *
 * Kept in separate folders:   src/models (schemas)   src/middleware (auth)
 *                             src/utils (email, audit log, migrations)
 *                             scripts/ (seed and import scripts)
 *
 * This file, top to bottom:
 *   1. CONFIG      env, MongoDB, CORS, Google sign-in, consultants, Express setup
 *   2. APIs        each API: its route, then its controller right below it
 *                  /api/health · /api/auth · /api/admin · /api/flood-hotspots
 *                  /api/contact · /api/analytics · /api/sites
 *                  /api/project-submissions · /api/layers · /api/design-calculator
 *   3. START       connect to MongoDB and start listening
 *
 * Run: node server.js   (npm run dev uses nodemon)
 */


// ════════════════════════════════════════════════════════════════════════════
// 1. CONFIG
// ════════════════════════════════════════════════════════════════════════════


// ── Environment ──────────────────────────────────────────────────────────────
// Reads backend/.env. Tests set NODE_ENV=test and their own values instead,
// so they never pick up the real database or email settings.
if (process.env.NODE_ENV !== 'test') require('dotenv').config();

// ── Packages ─────────────────────────────────────────────────────────────────
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const compression = require('compression');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { OAuth2Client } = require('google-auth-library');

// ── Models (schemas) ─────────────────────────────────────────────────────────
const User = require('./src/models/User');
const AuditLog = require('./src/models/AuditLog');
const FailedLogin = require('./src/models/FailedLogin');
const Project = require('./src/models/Project');
const Well = require('./src/models/Well');
const SiteProject = require('./src/models/SiteProject');
const Intervention = require('./src/models/Intervention');
const Funding = require('./src/models/Funding');
const ProjectSubmission = require('./src/models/ProjectSubmission');
const AdminFloodHotspot = require('./src/models/AdminFloodHotspot');
const { LAYER_MODELS } = require('./src/models/mapLayers');

// ── Middleware and utils ─────────────────────────────────────────────────────
const { protect, admin } = require('./src/middleware/authMiddleware');
const { logAudit, diffFields } = require('./src/utils/audit');
const { sendEmail } = require('./src/utils/mailer');
const { roleForPersona } = require('./src/utils/roles');
const migratePendingUsers = require('./src/utils/migratePendingUsers');

// ── Server port ──────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5001;

// ── MongoDB connection ───────────────────────────────────────────────────────
// The link is MONGO_URI in backend/.env (on AWS it comes from Secrets Manager).
const connectDB = async () => {
  mongoose.set('bufferCommands', false); // Disable command buffering to prevent hanging queries when offline
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 45000, // Wait up to 45 seconds to find the MongoDB server on a slow network
    });
    console.log(`✅ MongoDB Connected`);
    return conn;
  } catch (err) {
    console.error('❌ MongoDB Connection Error:', err);
  }
};

// ── CORS: which websites may call this API ───────────────────────────────────
const allowedOrigins = [
  'http://localhost:5173',             // For local development
  'http://localhost:3000',             // For local preview
  'https://climatesolutions.ai',       // Production frontend
  'https://blr.climatesolutions.ai',   // Bangalore frontend
  'https://beta.climatesolutions.ai',  // Beta frontend
  'https://betaapi.climatesolutions.ai', // Beta backend / origin
  'https://api.climatesolutions.ai',   // Production API origin
];

const corsOptions = {
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps, curl, or server-to-server)
    if (!origin) return callback(null, true);

    if (
      allowedOrigins.includes(origin) ||
      /^https?:\/\/([a-zA-Z0-9-]+\.)*climatesolutions\.ai$/.test(origin)
    ) {
      return callback(null, true);
    }

    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type', 'Accept', 'X-Requested-With'],
  optionsSuccessStatus: 200,
};

// ── Google sign-in ───────────────────────────────────────────────────────────
// OAuth client ID for "Sign in with Google". It is public (it is sent to every browser),
// so it can live in code; GOOGLE_CLIENT_ID overrides it. Must match VITE_GOOGLE_CLIENT_ID in the frontend.
const GOOGLE_CLIENT_ID =
  process.env.GOOGLE_CLIENT_ID || '660304717733-g5d02t6mn67jcppsoc0ef0m9go39qe8a.apps.googleusercontent.com';
const googleClient = new OAuth2Client();

// ── Consultants ("Show interest" emails) ─────────────────────────────────────
// Consultant / agency inboxes for "Show interest" emails. Keys match AG in
// frontend/src/components/NewProjectsView.jsx. An agency without an email cannot be contacted.
// Each address can be overridden with an env var, e.g. CONSULTANT_EMAIL_WELLLABS.
const CONSULTANTS = {
  // welllabs: { name: 'WELL Labs', email: 'welllabs.jaltol@ifmr.ac.in' },
  welllabs: { name: 'WELL Labs', email: 'welllabs.jaltol@ifmr.ac.in' },
  fol: { name: 'Friends of Lakes', email: '' },
  malligavad: { name: 'Malligavad Foundation', email: '' },
  biome: { name: 'Biome Environmental Trust', email: '' },
  unitedway: { name: 'United Way Bengaluru', email: '' },
  trust: { name: 'Lake committee trust', email: '' },
};

const consultantById = (id) => {
  const entry = CONSULTANTS[id];
  if (!entry) return null;
  const override = process.env[`CONSULTANT_EMAIL_${String(id).toUpperCase()}`];
  return { ...entry, email: (override || entry.email || '').trim() };
};

// ── Express app ──────────────────────────────────────────────────────────────
const app = express();

// Behind one nginx proxy in production; lets req.ip (used by the admin login
// rate limiter) be the real client IP instead of nginx's.
app.set('trust proxy', 1);

app.use(cors(corsOptions));
// gzip responses: map layers are several MB of JSON
app.use(compression());
app.use(cookieParser());
// Larger limit so admins can bulk import CSV / GeoJSON data layers
app.use(express.json({ limit: '10mb' }));


// ════════════════════════════════════════════════════════════════════════════
// 2. APIs
// ════════════════════════════════════════════════════════════════════════════


// ════════════════════════════════════════════════════════════════════════════
// HEALTH
// GET /   ·   GET /api/health
// ════════════════════════════════════════════════════════════════════════════


// ── GET / ───────────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.send('🚀 Bangalore MERN API is running...');
});

// ── GET /api/health ─────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Backend is connected to frontend!',
    timestamp: new Date()
  });
});


// ════════════════════════════════════════════════════════════════════════════
// AUTH  /api/auth
// Sign up, sign in (password and Google), profile, password links, tours, user admin
// ════════════════════════════════════════════════════════════════════════════

const authRouter = express.Router();
app.use('/api/auth', authRouter);

// Shared auth helpers
const ADMIN_RESET_EMAIL = 'welllabs.jaltol@ifmr.ac.in';
const ADMIN_RESET_HOURS = 24;
const formatUserResponse = (user, token) => ({
  _id: user._id,
  userId: user.userId || `USR-${(user.persona || 'USR').toUpperCase().slice(0, 3)}-${user._id.toString().slice(-6).toUpperCase()}`,
  name: user.name,
  email: user.email,
  role: user.role === 'Donor' ? 'Funder' : user.role,
  persona: user.persona || 'citizen',
  userType: user.userType || '',
  phone: user.phone || '',
  address: user.address || '',
  organization: user.organization || '',
  profile: user.profile || '',
  areasOfInterest: user.areasOfInterest || '',
  focusThemes: user.focusThemes || '',
  pastProjects: user.pastProjects || '',
  roleSpecificData: user.roleSpecificData || {},
  authProvider: user.authProvider || 'local',
  avatar: user.avatar || '',
  isProfileComplete: user.isProfileComplete || false,
  hasSeenTour: Boolean(user.hasSeenTour),
  seenTours: Array.isArray(user.seenTours) ? user.seenTours : [],
  token: token || undefined,
});
// Role assigned from what the user chose at registration (also used for invites)
const roleForRegistration = ({ email, persona, userType }) => {
  if (email === process.env.ADMIN_EMAIL) return 'Admin';
  if (email.endsWith('@ifmr.ac.in')) return 'WELL Labs1';
  return roleForPersona({ persona, userType });
};
const SUSPENDED_MESSAGE = 'This account has been suspended. Contact the administrator.';
const generateToken = (user) => {
  const secret = process.env.JWT_SECRET || 'fallback_secret_key_change_me_later';
  return jwt.sign({ id: user._id, role: user.role, tv: user.tokenVersion || 0 }, secret, { expiresIn: '30d' });
};
const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');
const findUserByPasswordToken = (token) =>
  User.findOne({
    passwordTokenHash: hashToken(token),
    passwordTokenExpires: { $gt: new Date() },
  }).select('+passwordTokenHash +passwordTokenPurpose +passwordTokenExpires');
const frontendOrigin = (value) => {
  const origin = String(value || '').trim().replace(/\/$/, '');
  if (allowedOrigins.includes(origin)) return origin;
  if (process.env.FRONTEND_URL) return String(process.env.FRONTEND_URL).trim().replace(/\/$/, '');
  return 'https://beta.climatesolutions.ai';
};

// ── POST /api/auth/register ─────────────────────────────────────────────────
authRouter.post('/register', (req, res) => {
  console.log('📝 Register request received');
  register(req, res);
});

// @desc    Register a new user
// @route   POST /api/auth/register
async function register(req, res) {
  try {
    const {
      userId,
      name,
      email,
      password,
      persona = 'citizen',
      userType = '',
      phone = '',
      address = '',
      organization = '',
      profile = '',
      areasOfInterest = [],
      focusThemes = [],
      pastProjects = '',
      roleSpecificData = {},
    } = req.body;

    const userExists = await User.findOne({ email: email.toLowerCase() });
    if (userExists) {
      const personaLabels = {
        citizen: 'Citizen',
        designer: 'Designer',
        funder: 'Funder',
        govt: 'Govt Official',
      };
      const existingPersona = (userExists.persona || 'citizen').toLowerCase();
      const existingLabel = personaLabels[existingPersona] || userExists.role || 'another';
      return res.status(400).json({
        message: `An account with this email is already registered under the "${existingLabel}" role. Please return to the home page and sign in as "${existingLabel}".`
      });
    }

    const assignedRole = roleForRegistration({ email, persona, userType });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const generatedUserId = userId || `USR-${persona.toUpperCase().slice(0, 3)}-${Math.floor(100000 + Math.random() * 900000)}`;

    const user = await User.create({
      userId: generatedUserId,
      name,
      email: email.toLowerCase(),
      password: hashedPassword,
      role: assignedRole,
      persona,
      userType,
      phone,
      address,
      organization,
      profile,
      areasOfInterest,
      focusThemes,
      pastProjects,
      roleSpecificData,
      authProvider: 'local',
      isProfileComplete: true,
    });

    if (user) {
      const token = generateToken(user);
      res.cookie('token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 24 * 60 * 60 * 1000, // 1 day
      });

      res.status(201).json(formatUserResponse(user, token));
    } else {
      res.status(400).json({ message: 'Invalid user data' });
    }
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ message: 'Server error during registration', error: error.message });
  }
}

// ── POST /api/auth/login ────────────────────────────────────────────────────
authRouter.post('/login', (req, res) => {
  console.log('🔐 Login request received');
  login(req, res);
});

// @desc    Authenticate a user
// @route   POST /api/auth/login
async function login(req, res) {
  try {
    const { email, password, persona } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() });

    if (!user) {
      return res.status(401).json({ message: 'No account found with this email for the selected role.' });
    }

    // Role / Persona verification: prevent logging in with a different role
    // (Admins are exempt and can log in anywhere)
    if (persona && user.role !== 'Admin') {
      const userPersona = (user.persona || 'citizen').toLowerCase();
      const requestedPersona = persona.toLowerCase();

      if (userPersona !== requestedPersona) {
        return res.status(401).json({
          message: 'No account found with this email for the selected role.'
        });
      }
    }

    if (!user.password || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (user.status === 'suspended') {
      return res.status(403).json({ message: SUSPENDED_MESSAGE });
    }

    // Auto-update legacy Donor role to Funder
    if (user.role === 'Donor') {
      user.role = 'Funder';
    }
    user.lastLoginAt = new Date();
    await user.save();

    const token = generateToken(user);
    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 24 * 60 * 60 * 1000, // 1 day
    });

    res.json(formatUserResponse(user, token));
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error during login', error: error.message });
  }
}

// ── POST /api/auth/admin/login  (hidden admin portal) ───────────────────────
// 5 failed attempts per IP every 15 minutes; successful logins don't count.
const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many admin login attempts. Please try again in 15 minutes.' },
});

authRouter.post('/admin/login', adminLoginLimiter, adminLogin);

// @desc    Authenticate an administrator (hidden admin portal)
// @route   POST /api/auth/admin/login
async function adminLogin(req, res) {
  // Same message for every failure so the response never reveals
  // whether the email exists or whether the account is an admin.
  const INVALID = 'Invalid admin credentials';

  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    const passwordOk = !!(user && user.password && (await bcrypt.compare(password, user.password)));

    const reason = !user
      ? 'Unknown email'
      : !passwordOk
        ? 'Wrong password'
        : user.role !== 'Admin'
          ? 'Not an admin account'
          : user.status === 'suspended'
            ? 'Account suspended'
            : null;

    if (reason) {
      console.warn(`⚠️  Failed admin login for "${email}" from ${req.ip}: ${reason}`);
      await FailedLogin.create({
        email: email.toLowerCase().trim(),
        ip: req.ip,
        userAgent: String(req.headers['user-agent'] || '').slice(0, 300),
        reason,
        route: 'admin',
      }).catch((err) => console.error('Failed-login log write failed:', err.message));
      return res.status(401).json({ message: INVALID });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = generateToken(user);
    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 24 * 60 * 60 * 1000,
    });

    console.log(`🛡️  Admin login: ${user.email} from ${req.ip}`);
    res.json(formatUserResponse(user, token));
  } catch (error) {
    console.error('Admin login error:', error);
    res.status(500).json({ message: 'Server error during admin login' });
  }
}

// ── POST /api/auth/admin/forgot-password ────────────────────────────────────
const adminResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many reset emails. Please try again in 15 minutes.' },
});

authRouter.post('/admin/forgot-password', adminResetLimiter, forgotAdminPassword);

const sendAdminResetEmail = ({ to, link, accountEmail, accountName }) =>
  sendEmail({
    to,
    subject: 'WELL Labs admin password reset',
    content: {
      heading: 'Reset the admin password',
      intro: 'Someone asked to reset the password for the Climate Solutions admin account. Open the link below to choose a new password.',
      rows: [
        ['Name', accountName || 'WELL Labs Admin'],
        ['Admin account', accountEmail],
      ],
      button: { label: 'Choose a new password', url: link },
      footer: `The link expires in ${ADMIN_RESET_HOURS} hours and works once. If you did not ask for this, you can ignore this email.`,
    },
  });

// @desc    Email an admin password reset link to the WELL Labs inbox
// @route   POST /api/auth/admin/forgot-password
async function forgotAdminPassword(req, res) {
  try {
    const admins = await User.find({ role: 'Admin' }).sort({ updatedAt: -1 });
    const preferredEmail = String(process.env.ADMIN_EMAIL || '').toLowerCase().trim();
    let admin = admins.find((user) => user.email === ADMIN_RESET_EMAIL)
      || admins.find((user) => preferredEmail && user.email === preferredEmail)
      || admins[0];

    // With no Admin in the database, the link lets the WELL Labs inbox claim the
    // admin account. The role is only granted once the link is used.
    const purpose = admin ? 'reset' : 'admin-setup';
    let createdPlaceholder = false;
    if (!admin) {
      admin = await User.findOne({ email: ADMIN_RESET_EMAIL });
      if (!admin) {
        admin = new User({
          name: 'WELL Labs Admin',
          email: ADMIN_RESET_EMAIL,
          persona: 'admin',
          status: 'invited',
        });
        createdPlaceholder = true;
      }
      console.log('[admin-reset] no admin account found, sending admin setup link', {
        account: admin.email,
        newAccount: createdPlaceholder,
      });
    }

    const token = crypto.randomBytes(32).toString('hex');
    const pageOrigin = frontendOrigin(req.body?.origin || req.headers.origin);
    const link = `${pageOrigin}/set-password?token=${token}`;
    admin.passwordTokenHash = hashToken(token);
    admin.passwordTokenPurpose = purpose;
    admin.passwordTokenExpires = new Date(Date.now() + ADMIN_RESET_HOURS * 60 * 60 * 1000);
    await admin.save();

    console.log('[admin-reset] sending link', {
      account: admin.email,
      to: ADMIN_RESET_EMAIL,
      purpose,
      origin: pageOrigin,
      expiresAt: admin.passwordTokenExpires,
    });

    const sent = await sendAdminResetEmail({
      to: ADMIN_RESET_EMAIL,
      link,
      accountEmail: admin.email,
      accountName: admin.name,
    });

    if (!sent.ok) {
      if (createdPlaceholder) {
        await admin.deleteOne();
      } else {
        admin.passwordTokenHash = null;
        admin.passwordTokenPurpose = null;
        admin.passwordTokenExpires = null;
        await admin.save();
      }
      // Not 502: Cloudflare replaces origin 502s with its own page (no CORS headers),
      // which hides this message from the browser.
      return res.status(500).json({ message: `The reset email could not be sent: ${sent.message}` });
    }

    await logAudit(req, {
      action: 'admin.forgot_password',
      targetType: 'user',
      targetId: admin._id,
      targetLabel: admin.email,
      changes: { sentTo: ADMIN_RESET_EMAIL },
    });

    res.json({
      message: `Reset link sent to ${ADMIN_RESET_EMAIL}. Open that inbox and use the link to choose a new password. The link expires in 24 hours.`,
      email: ADMIN_RESET_EMAIL,
    });
  } catch (error) {
    console.error('Admin forgot-password error:', error);
    res.status(500).json({ message: 'Server error sending the reset email' });
  }
}

// ── GET /api/auth/password-token/:token ─────────────────────────────────────
const passwordLinkLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many attempts. Please try again in 15 minutes.' },
});

authRouter.get('/password-token/:token', passwordLinkLimiter, getPasswordTokenInfo);

// @desc    Check a password reset / invite link before showing the form
// @route   GET /api/auth/password-token/:token
async function getPasswordTokenInfo(req, res) {
  try {
    const user = await findUserByPasswordToken(req.params.token);
    if (!user) {
      return res.status(400).json({ message: 'This link is invalid or has expired. Ask the administrator for a new one.' });
    }
    const adminSetup = user.passwordTokenPurpose === 'admin-setup';
    res.json({
      purpose: user.passwordTokenPurpose,
      email: user.email,
      name: user.name,
      persona: adminSetup ? 'admin' : user.persona,
      role: adminSetup ? 'Admin' : user.role,
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error checking link' });
  }
}

// ── POST /api/auth/set-password ─────────────────────────────────────────────
authRouter.post('/set-password', passwordLinkLimiter, setPasswordWithToken);

// @desc    Set a new password using a reset / invite link
// @route   POST /api/auth/set-password
async function setPasswordWithToken(req, res) {
  try {
    const { token, password } = req.body || {};
    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters' });
    }
    const user = await findUserByPasswordToken(token);
    if (!user) {
      return res.status(400).json({ message: 'This link is invalid or has expired. Ask the administrator for a new one.' });
    }

    const purpose = user.passwordTokenPurpose;
    user.password = await bcrypt.hash(password, 10);
    user.authProvider = 'local';
    user.passwordTokenHash = null;
    user.passwordTokenPurpose = null;
    user.passwordTokenExpires = null;
    // Sign out every existing session after a password change
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    if (user.status === 'invited') {
      user.status = 'active';
      user.isProfileComplete = true;
    }
    if (purpose === 'admin-setup') {
      user.role = 'Admin';
      user.persona = 'admin';
      user.status = 'active';
      user.isProfileComplete = true;
    }
    await user.save();

    console.log(`🔑 Password set via ${purpose} link for ${user.email}`);
    res.json({ message: 'Password saved. You can now sign in.', persona: user.persona });
  } catch (error) {
    console.error('Set password error:', error);
    res.status(500).json({ message: 'Server error saving password' });
  }
}

// ── POST /api/auth/google ───────────────────────────────────────────────────
authRouter.post('/google', (req, res) => {
  console.log('🌐 Google auth request received');
  googleAuth(req, res);
});

// @desc    Authenticate or register with Google OAuth
// @route   POST /api/auth/google
async function googleAuth(req, res) {
  try {
    const { credential } = req.body || {};
    const persona = ['govt', 'funder', 'designer', 'citizen'].includes(req.body?.persona) ? req.body.persona : 'citizen';
    const clientId = GOOGLE_CLIENT_ID;
    if (!credential) {
      return res.status(400).json({ message: 'Google credential is required' });
    }

    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: clientId });
      payload = ticket.getPayload();
    } catch (err) {
      console.warn('Rejected Google credential:', err.message);
      return res.status(401).json({ message: 'Google sign-in could not be verified. Please try again.' });
    }
    if (!payload?.email || !payload.email_verified) {
      return res.status(401).json({ message: 'Your Google account email is not verified.' });
    }

    const googleUserEmail = payload.email;
    const googleUserName = payload.name;
    const googleUserAvatar = payload.picture;
    const googleUserId = payload.sub;

    let user = await User.findOne({ email: googleUserEmail.toLowerCase() });

    if (user) {
      // Admins sign in only through the admin portal
      if (user.role === 'Admin') {
        return res.status(403).json({ message: 'This account must sign in with email and password.' });
      }
      if (user.status === 'suspended') {
        return res.status(403).json({ message: SUSPENDED_MESSAGE });
      }

      // Role / Persona verification: prevent logging in with a different role
      if (persona && user.role !== 'Admin' && user.isProfileComplete) {
        const userPersona = (user.persona || 'citizen').toLowerCase();
        const requestedPersona = persona.toLowerCase();

        if (userPersona !== requestedPersona) {
          return res.status(401).json({
            message: 'No account found with this email for the selected role.'
          });
        }
      }

      // Existing user: Google has verified the email, so link the account
      if (!user.googleId) {
        user.googleId = googleUserId;
        user.avatar = user.avatar || googleUserAvatar;
      }
      if (user.status === 'invited') user.status = 'active';
      user.lastLoginAt = new Date();
      await user.save();

      const token = generateToken(user);
      res.cookie('token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 24 * 60 * 60 * 1000,
      });

      return res.json({
        success: true,
        user: formatUserResponse(user, token),
        isNewUser: false,
        isProfileComplete: user.isProfileComplete,
      });
    } else {
      // New user from Google
      const generatedUserId = `USR-GOOG-${Math.floor(100000 + Math.random() * 900000)}`;
      user = await User.create({
        userId: generatedUserId,
        name: googleUserName || 'Google User',
        email: googleUserEmail.toLowerCase(),
        avatar: googleUserAvatar || '',
        googleId: googleUserId || '',
        authProvider: 'google',
        role: roleForPersona({ persona }),
        persona,
        isProfileComplete: false,
        lastLoginAt: new Date(),
      });

      const token = generateToken(user);
      res.cookie('token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 24 * 60 * 60 * 1000,
      });

      return res.status(201).json({
        success: true,
        user: formatUserResponse(user, token),
        isNewUser: true,
        isProfileComplete: false,
        needsProfileCompletion: true,
      });
    }
  } catch (error) {
    console.error('Google auth error:', error);
    res.status(500).json({ message: 'Server error during Google authentication', error: error.message });
  }
}

// ── POST /api/auth/complete-profile ─────────────────────────────────────────
authRouter.post('/complete-profile', protect, (req, res) => {
  console.log('📋 Complete profile request received');
  completeProfile(req, res);
});

// @desc    Complete profile after Google SSO or partial registration
// @route   POST /api/auth/complete-profile
async function completeProfile(req, res) {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (user.isProfileComplete) {
      return res.status(400).json({ message: 'Your profile is already complete' });
    }

    const {
      name,
      phone,
      address,
      organization,
      persona,
      userType,
      profile,
      areasOfInterest,
      focusThemes,
      pastProjects,
      roleSpecificData,
    } = req.body;

    if (name) user.name = name;
    if (phone !== undefined) user.phone = phone;
    if (address !== undefined) user.address = address;
    if (organization !== undefined) user.organization = organization;
    if (persona) user.persona = persona;
    if (userType !== undefined) user.userType = userType;
    if (profile !== undefined) user.profile = profile;
    if (areasOfInterest !== undefined) user.areasOfInterest = areasOfInterest;
    if (focusThemes !== undefined) user.focusThemes = focusThemes;
    if (pastProjects !== undefined) user.pastProjects = pastProjects;
    if (roleSpecificData !== undefined) {
      user.roleSpecificData = {
        ...user.roleSpecificData,
        ...roleSpecificData,
      };
    }

    if (!['Admin', 'WELL Labs1', 'WELL Labs2'].includes(user.role)) {
      user.role = roleForPersona({ persona: user.persona, userType: user.userType });
    }

    user.isProfileComplete = true;
    const updatedUser = await user.save();
    const token = generateToken(updatedUser);

    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 24 * 60 * 60 * 1000,
    });

    res.json({
      success: true,
      user: formatUserResponse(updatedUser, token),
    });
  } catch (error) {
    console.error('Complete profile error:', error);
    res.status(500).json({ message: 'Error completing profile', error: error.message });
  }
}

// ── GET /api/auth/me ────────────────────────────────────────────────────────
authRouter.get('/me', protect, (req, res) => {
  console.log('🔍 Me request for user', req.user?.email);
  getMe(req, res);
});

async function getMe(req, res) {
  try {
    const user = await User.findById(req.user._id).select('-password');
    if (user) {
      if (user.role === 'Donor') {
        user.role = 'Funder';
        await user.save();
      }
      res.json(formatUserResponse(user));
    } else {
      res.status(404).json({ message: 'User not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server error retrieving profile' });
  }
}

// ── POST /api/auth/logout ───────────────────────────────────────────────────
authRouter.post('/logout', (req, res) => {
  console.log('🚪 Logout request');
  logout(req, res);
});

async function logout(req, res) {
  res.cookie('token', '', {
    httpOnly: true,
    expires: new Date(0),
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 0
  });
  res.json({ message: 'Logged out successfully' });
}

// ── POST /api/auth/tour-completed ───────────────────────────────────────────
authRouter.post('/tour-completed', protect, (req, res) => {
  console.log('🚩 Tour completed request for user', req.user?.email);
  markTourCompleted(req, res);
});

// @desc    Mark tour as completed for authenticated user
// @route   POST /api/auth/tour-completed
async function markTourCompleted(req, res) {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    const { tourId } = req.body || {};
    if (tourId !== undefined && (typeof tourId !== 'string' || !/^[a-z0-9-]{1,64}$/.test(tourId))) {
      return res.status(400).json({ message: 'Invalid tour id' });
    }
    user.hasSeenTour = true;
    if (tourId && !user.seenTours.includes(tourId)) {
      user.seenTours.push(tourId);
    }
    await user.save();
    res.json({ success: true, hasSeenTour: true, seenTours: user.seenTours });
  } catch (error) {
    console.error('Error marking tour completed:', error);
    res.status(500).json({ message: 'Server error updating tour status' });
  }
}

// ── GET /api/auth/users  (admin) ────────────────────────────────────────────
authRouter.get('/users', protect, admin, getAllUsers);

// @desc    Get all users (Admin only)
// @route   GET /api/auth/users
async function getAllUsers(req, res) {
  try {
    const users = await User.find({ _id: { $ne: req.user._id } }).select('-password').sort({ createdAt: -1 });
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: 'Server error fetching users' });
  }
}

// ── PUT /api/auth/users/:id/role  (admin) ───────────────────────────────────
authRouter.put('/users/:id/role', protect, admin, updateUserRole);

// @desc    Update user role (Admin only)
// @route   PUT /api/auth/users/:id/role
async function updateUserRole(req, res) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    
    user.role = req.body.role;
    const updatedUser = await user.save();
    
    res.json(formatUserResponse(updatedUser));
  } catch (error) {
    res.status(500).json({ message: 'Server error updating role' });
  }
}

// ── PUT /api/auth/users/:id  (admin) ────────────────────────────────────────
authRouter.put('/users/:id', protect, admin, updateUser);

// Profile fields an admin may edit. Role, persona and password are deliberately
// excluded: role comes from what the user chose at registration.
const ADMIN_EDITABLE_FIELDS = [
  'name',
  'email',
  'phone',
  'address',
  'organization',
  'userType',
  'profile',
  'areasOfInterest',
  'focusThemes',
  'pastProjects',
];

// @desc    Update a user's details (Admin only)
// @route   PUT /api/auth/users/:id
async function updateUser(req, res) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const body = req.body || {};

    if (body.name !== undefined && !String(body.name).trim()) {
      return res.status(400).json({ message: 'Name cannot be empty' });
    }

    if (body.email !== undefined) {
      const email = String(body.email).toLowerCase().trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ message: 'Please enter a valid email address' });
      }
      const taken = await User.findOne({ email, _id: { $ne: user._id } });
      if (taken) {
        return res.status(400).json({ message: 'Another account already uses this email' });
      }
      body.email = email;
    }

    const before = user.toObject();

    for (const field of ADMIN_EDITABLE_FIELDS) {
      if (body[field] !== undefined) {
        user[field] = typeof body[field] === 'string' ? body[field].trim() : body[field];
      }
    }

    if (body.roleSpecificData && typeof body.roleSpecificData === 'object') {
      const current = user.roleSpecificData?.toObject?.() || user.roleSpecificData || {};
      user.roleSpecificData = {
        ...current,
        ...['cinNumber', 'department', 'notes'].reduce((acc, key) => {
          if (body.roleSpecificData[key] !== undefined) acc[key] = String(body.roleSpecificData[key]).trim();
          return acc;
        }, {}),
      };
    }

    const updatedUser = await user.save();
    const after = updatedUser.toObject();
    const changes = diffFields(before, after, ADMIN_EDITABLE_FIELDS);
    const cinChange = diffFields(before.roleSpecificData, after.roleSpecificData, ['cinNumber', 'department', 'notes']);
    Object.entries(cinChange).forEach(([k, v]) => { changes[`roleSpecificData.${k}`] = v; });
    await logAudit(req, {
      action: 'user.update',
      targetType: 'user',
      targetId: updatedUser._id,
      targetLabel: updatedUser.email,
      changes,
    });
    console.log(`✏️  Admin ${req.user.email} updated user ${updatedUser.email}`);
    res.json({ ...formatUserResponse(updatedUser), createdAt: updatedUser.createdAt });
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({ message: 'Server error updating user' });
  }
}

// ── DELETE /api/auth/users/:id  (admin) ─────────────────────────────────────
authRouter.delete('/users/:id', protect, admin, deleteUser);

// @desc    Delete a user (Admin only)
// @route   DELETE /api/auth/users/:id
async function deleteUser(req, res) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (user._id.equals(req.user._id)) {
      return res.status(400).json({ message: 'You cannot delete your own account' });
    }
    if (user.role === 'Admin') {
      return res.status(403).json({ message: 'Admin accounts cannot be deleted' });
    }

    await user.deleteOne();
    await logAudit(req, {
      action: 'user.delete',
      targetType: 'user',
      targetId: user._id,
      targetLabel: user.email,
      changes: { name: user.name, email: user.email, role: user.role },
    });
    console.log(`🗑️  Admin ${req.user.email} deleted user ${user.email}`);
    res.json({ message: 'User deleted', _id: user._id });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ message: 'Server error deleting user' });
  }
}


// ════════════════════════════════════════════════════════════════════════════
// ADMIN  /api/admin
// Every route here needs an admin login (protect + admin)
// ════════════════════════════════════════════════════════════════════════════

const adminRouter = express.Router();
app.use('/api/admin', adminRouter);
adminRouter.use(protect, admin);

// Shared admin helpers
const RESET_LINK_HOURS = 24;
const INVITE_LINK_DAYS = 7;
const MAX_IMPORT_ROWS = 5000;
const PERSONAS = ['govt', 'funder', 'designer', 'citizen'];
const issuePasswordToken = (user, purpose, ttlMs) => {
  const token = crypto.randomBytes(32).toString('hex');
  user.passwordTokenHash = hashToken(token);
  user.passwordTokenPurpose = purpose;
  user.passwordTokenExpires = new Date(Date.now() + ttlMs);
  return token;
};
// Emails an invite or reset link to the user. The admin still sees the link, so a failed email is not fatal.
const emailPasswordLink = async (req, user, token, purpose) => {
  const link = `${frontendOrigin(req.headers.origin)}/set-password?token=${token}`;
  const invite = purpose === 'invite';
  const sent = await sendEmail({
    to: user.email,
    subject: invite ? 'You are invited to Climate Solutions' : 'Reset your Climate Solutions password',
    content: {
      heading: invite ? `Welcome, ${user.name}` : 'Reset your password',
      intro: invite
        ? 'An administrator has created a Climate Solutions account for you. Open the link below to choose your password and sign in.'
        : 'An administrator has sent you a link to choose a new password for your Climate Solutions account.',
      rows: [['Account', user.email]],
      button: { label: invite ? 'Set your password' : 'Choose a new password', url: link },
      footer: `The link expires on ${user.passwordTokenExpires.toUTCString()} and works once.`,
    },
  });
  return { emailed: sent.ok, emailError: sent.ok ? undefined : sent.message };
};
const findTargetUser = async (req, res) => {
  const user = await User.findById(req.params.id).catch(() => null);
  if (!user) {
    res.status(404).json({ message: 'User not found' });
    return null;
  }
  return user;
};
const publicUser = (user) => {
  const obj = user.toObject();
  delete obj.password;
  delete obj.passwordTokenHash;
  delete obj.passwordTokenPurpose;
  delete obj.passwordTokenExpires;
  return obj;
};

// ── POST /api/admin/users/invite ────────────────────────────────────────────
adminRouter.post('/users/invite', inviteUser);

// POST /api/admin/users/invite
async function inviteUser(req, res) {
  try {
    const { name, email, persona, userType = '', organization = '', phone = '' } = req.body || {};
    const cleanEmail = String(email || '').toLowerCase().trim();

    if (!String(name || '').trim()) return res.status(400).json({ message: 'Name is required' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return res.status(400).json({ message: 'Please enter a valid email address' });
    if (!PERSONAS.includes(persona)) return res.status(400).json({ message: 'Please choose a role' });
    if (await User.exists({ email: cleanEmail })) return res.status(400).json({ message: 'An account with this email already exists' });

    const role = roleForRegistration({ email: cleanEmail, persona, userType });
    if (role === 'Admin') return res.status(400).json({ message: 'The admin account cannot be invited' });

    const user = new User({
      userId: `USR-${persona.toUpperCase().slice(0, 3)}-${Math.floor(100000 + Math.random() * 900000)}`,
      name: String(name).trim(),
      email: cleanEmail,
      persona,
      userType,
      organization: String(organization).trim(),
      phone: String(phone).trim(),
      role,
      status: 'invited',
      authProvider: 'local',
      invitedBy: req.user._id,
    });
    const token = issuePasswordToken(user, 'invite', INVITE_LINK_DAYS * 24 * 3600 * 1000);
    await user.save();

    await logAudit(req, {
      action: 'user.invite',
      targetType: 'user',
      targetId: user._id,
      targetLabel: user.email,
      changes: { name: user.name, persona, userType, role },
    });
    const delivery = await emailPasswordLink(req, user, token, 'invite');
    res.status(201).json({ user: publicUser(user), token, expiresAt: user.passwordTokenExpires, ...delivery });
  } catch (error) {
    console.error('Invite user error:', error);
    res.status(500).json({ message: 'Server error inviting user' });
  }
}

// ── POST /api/admin/users/:id/suspend ───────────────────────────────────────
adminRouter.post('/users/:id/suspend', suspendUser);

// ─── Users ──────────────────────────────────────────────────────────────────

// POST /api/admin/users/:id/suspend
async function suspendUser(req, res) {
  try {
    const user = await findTargetUser(req, res);
    if (!user) return;
    if (user._id.equals(req.user._id) || user.role === 'Admin') {
      return res.status(403).json({ message: 'Admin accounts cannot be suspended' });
    }
    const reason = String(req.body?.reason || '').trim().slice(0, 300);
    user.status = 'suspended';
    user.suspendedAt = new Date();
    user.suspendedReason = reason;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    await logAudit(req, {
      action: 'user.suspend',
      targetType: 'user',
      targetId: user._id,
      targetLabel: user.email,
      changes: { status: { from: 'active', to: 'suspended' }, reason },
    });
    res.json(publicUser(user));
  } catch (error) {
    console.error('Suspend user error:', error);
    res.status(500).json({ message: 'Server error suspending user' });
  }
}

// ── POST /api/admin/users/:id/activate ──────────────────────────────────────
adminRouter.post('/users/:id/activate', activateUser);

// POST /api/admin/users/:id/activate
async function activateUser(req, res) {
  try {
    const user = await findTargetUser(req, res);
    if (!user) return;
    const hasPassword = !!(await User.exists({ _id: user._id, password: { $nin: [null, ''] } }));
    const from = user.status;
    user.status = hasPassword || user.authProvider === 'google' ? 'active' : 'invited';
    user.suspendedAt = null;
    user.suspendedReason = '';
    await user.save();
    await logAudit(req, {
      action: 'user.activate',
      targetType: 'user',
      targetId: user._id,
      targetLabel: user.email,
      changes: { status: { from, to: user.status } },
    });
    res.json(publicUser(user));
  } catch (error) {
    console.error('Activate user error:', error);
    res.status(500).json({ message: 'Server error reactivating user' });
  }
}

// ── POST /api/admin/users/:id/reset-link ────────────────────────────────────
adminRouter.post('/users/:id/reset-link', createResetLink);

// POST /api/admin/users/:id/reset-link
async function createResetLink(req, res) {
  try {
    const user = await findTargetUser(req, res);
    if (!user) return;
    const purpose = user.status === 'invited' ? 'invite' : 'reset';
    const ttl = purpose === 'invite' ? INVITE_LINK_DAYS * 24 * 3600 * 1000 : RESET_LINK_HOURS * 3600 * 1000;
    const token = issuePasswordToken(user, purpose, ttl);
    await user.save();
    await logAudit(req, {
      action: purpose === 'invite' ? 'user.invite_link' : 'user.reset_link',
      targetType: 'user',
      targetId: user._id,
      targetLabel: user.email,
    });
    const delivery = await emailPasswordLink(req, user, token, purpose);
    res.json({ token, purpose, expiresAt: user.passwordTokenExpires, ...delivery });
  } catch (error) {
    console.error('Reset link error:', error);
    res.status(500).json({ message: 'Server error creating reset link' });
  }
}

// ── POST /api/admin/users/:id/force-logout ──────────────────────────────────
adminRouter.post('/users/:id/force-logout', forceLogout);

// POST /api/admin/users/:id/force-logout
async function forceLogout(req, res) {
  try {
    const user = await findTargetUser(req, res);
    if (!user) return;
    if (user._id.equals(req.user._id)) {
      return res.status(400).json({ message: 'Use Sign Out to end your own session' });
    }
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    await logAudit(req, {
      action: 'user.force_logout',
      targetType: 'user',
      targetId: user._id,
      targetLabel: user.email,
    });
    res.json({ message: `${user.email} has been signed out of all sessions` });
  } catch (error) {
    console.error('Force logout error:', error);
    res.status(500).json({ message: 'Server error signing user out' });
  }
}

// ── GET /api/admin/audit ────────────────────────────────────────────────────
adminRouter.get('/audit', getAuditLogs);

// ─── Audit trail & security ────────────────────────────────────────────────

// GET /api/admin/audit?targetType=&action=&q=&limit=
async function getAuditLogs(req, res) {
  try {
    const { targetType, action, q } = req.query;
    const limit = Math.min(Number(req.query.limit) || 200, 1000);
    const filter = {};
    if (targetType) filter.targetType = targetType;
    if (action) filter.action = action;
    if (q) {
      const rx = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ targetLabel: rx }, { adminEmail: rx }, { targetId: rx }];
    }
    const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
    res.json(logs);
  } catch (error) {
    res.status(500).json({ message: 'Server error fetching audit trail' });
  }
}

// ── GET /api/admin/failed-logins ────────────────────────────────────────────
adminRouter.get('/failed-logins', getFailedLogins);

// GET /api/admin/failed-logins?days=&limit=
async function getFailedLogins(req, res) {
  try {
    const days = Math.min(Number(req.query.days) || 30, 90);
    const limit = Math.min(Number(req.query.limit) || 200, 1000);
    const since = new Date(Date.now() - days * 24 * 3600 * 1000);
    const [attempts, byIp] = await Promise.all([
      FailedLogin.find({ createdAt: { $gte: since } }).sort({ createdAt: -1 }).limit(limit).lean(),
      FailedLogin.aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: '$ip', count: { $sum: 1 }, last: { $max: '$createdAt' }, emails: { $addToSet: '$email' } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
    ]);
    res.json({ attempts, byIp });
  } catch (error) {
    res.status(500).json({ message: 'Server error fetching failed logins' });
  }
}

// Data layers an admin can import (Admin → Data layers): fields and column names for each
const LAT = { key: 'latitude', label: 'Latitude', type: 'number', required: true, aliases: ['lat', 'y'] };
const LNG = { key: 'longitude', label: 'Longitude', type: 'number', required: true, aliases: ['lng', 'lon', 'long', 'x'] };
/**
 * Map layers that can receive imported data.
 * `aliases` are alternative column / property names accepted in CSV and GeoJSON.
 * `uniqueKey` rows are updated in place when the key already exists; layers
 * without one always insert new records.
 */
const LAYERS = {
  existing_interventions: {
    label: 'Existing Interventions',
    description: 'Points in the "What\'s happening in the city" layer.',
    model: Project,
    geoField: 'location',
    uniqueKey: 'projNo',
    fields: [
      { key: 'projName', label: 'Project name', type: 'string', required: true, aliases: ['proj_name', 'name'] },
      { key: 'projNo', label: 'Project number', type: 'string', aliases: ['proj_no', 'id'] },
      LAT,
      LNG,
      { key: 'status', label: 'Status', type: 'string', aliases: [] },
      { key: 'budget', label: 'Budget', type: 'string' },
      { key: 'timeline', label: 'Timeline', type: 'string' },
      { key: 'projLead', label: 'Project lead', type: 'string', aliases: ['proj_lead'] },
      { key: 'stakeholders', label: 'Stakeholders', type: 'string' },
      { key: 'tags', label: 'Tags', type: 'string' },
      { key: 'areaCatchment', label: 'Catchment area', type: 'string', aliases: ['area_catchment'] },
      { key: 'drainLength', label: 'Drain length', type: 'string', aliases: ['drain_length'] },
      { key: 'mediaLink', label: 'Media link', type: 'string', aliases: ['media_link'] },
      { key: 'wardName', label: 'Ward name', type: 'string', aliases: ['ward_name', 'ward'] },
      { key: 'corporation', label: 'Corporation', type: 'string' },
      { key: 'assembly', label: 'Assembly', type: 'string' },
    ],
  },
  wells: {
    label: 'Ground water wells',
    description: 'Points in the "Ground water risk in the city" layer.',
    model: Well,
    geoField: 'location',
    uniqueKey: null,
    fields: [
      { key: 'wellName', label: 'Well name', type: 'string', required: true, aliases: ['well_name', 'name'] },
      LAT,
      LNG,
      { key: 'wellType', label: 'Well type', type: 'string', aliases: ['well_type', 'type'] },
      { key: 'ownerName', label: 'Owner name', type: 'string', aliases: ['owner_name', 'owner'] },
      { key: 'yearDug', label: 'Year dug', type: 'string', aliases: ['year_dug'] },
      { key: 'lining', label: 'Lining', type: 'string' },
      { key: 'diameterFt', label: 'Diameter (ft)', type: 'string', aliases: ['diameter_ft'] },
      { key: 'depthFt', label: 'Depth (ft)', type: 'string', aliases: ['depth_ft'] },
      { key: 'waterLevelFt', label: 'Water level (ft)', type: 'string', aliases: ['water_level_ft'] },
      { key: 'ph', label: 'pH', type: 'number' },
      { key: 'tds', label: 'TDS', type: 'number' },
      { key: 'ec', label: 'EC', type: 'number' },
      { key: 'surveyorName', label: 'Surveyor name', type: 'string', aliases: ['surveyor_name'] },
      { key: 'surveyDate', label: 'Survey date', type: 'string', aliases: ['survey_date'] },
      { key: 'wardName', label: 'Ward name', type: 'string', aliases: ['ward_name', 'ward'] },
      { key: 'corporation', label: 'Corporation', type: 'string' },
    ],
  },
  bgg_sites: {
    label: 'City wide BGG projects (sites)',
    description: 'Sites in the "City wide BGG projects" layer. Rows whose site_id also exists in the Google Sheet are overwritten by the sheet when the server restarts.',
    model: SiteProject,
    geoField: 'location',
    uniqueKey: 'site_id',
    fields: [
      { key: 'site_id', label: 'Site ID', type: 'string', required: true, aliases: ['siteid', 'id'] },
      { key: 'name', label: 'Site name', type: 'string', required: true },
      { key: 'type', label: 'Site type', type: 'enum', required: true, options: ['lake', 'park', 'stormdrain', 'campus'] },
      LAT,
      LNG,
      { key: 'ward', label: 'Ward', type: 'string' },
      { key: 'bbmp_zone', label: 'BBMP zone', type: 'string', aliases: ['zone'] },
      { key: 'watershed', label: 'Watershed', type: 'string' },
      { key: 'implementing_agency', label: 'Implementing agency', type: 'string' },
      { key: 'current_stage', label: 'Current stage', type: 'string', aliases: ['stage'] },
      { key: 'total_cost', label: 'Total cost', type: 'string', aliases: ['cost'] },
      { key: 'project_start_year', label: 'Start year', type: 'string' },
      { key: 'project_end_year', label: 'End year', type: 'string' },
      { key: 'site_level_impact', label: 'Site level impact', type: 'string' },
      { key: 'context', label: 'Context', type: 'string' },
      { key: 'image_url', label: 'Image URL', type: 'string' },
    ],
  },
  bgg_interventions: {
    label: 'City wide BGG interventions',
    description: 'Interventions linked to a BGG site through site_id. Rows whose intervention_id also exists in the Google Sheet are overwritten by the sheet when the server restarts.',
    model: Intervention,
    geoField: 'location',
    uniqueKey: 'intervention_id',
    fields: [
      { key: 'intervention_id', label: 'Intervention ID', type: 'string', required: true, aliases: ['id'] },
      {
        key: 'type',
        label: 'Intervention type',
        type: 'enum',
        required: true,
        options: [
          'bioswale', 'raingarden', 'infiltration_trench', 'percolation', 'detention_basin',
          'constructed_wetlands', 'rainwater_harvesting', 'permeable_pathway', 'ecobloc',
          'tree_trench', 'swd_inlet', 'underground_tank', 'other',
        ],
      },
      { key: 'site_id', label: 'Site ID', type: 'string' },
      { key: 'site_name', label: 'Site name', type: 'string' },
      { ...LAT, required: false },
      { ...LNG, required: false },
      { key: 'ward', label: 'Ward', type: 'string' },
      { key: 'status', label: 'Status', type: 'string' },
      { key: 'year_implemented', label: 'Year implemented', type: 'string', aliases: ['year'] },
      { key: 'quantity', label: 'Quantity', type: 'number' },
      { key: 'notes', label: 'Notes', type: 'string' },
    ],
  },
  flood_hotspots: {
    label: 'Flooding hotspots',
    description: 'Admin-added points for the "Flooding Hotspots" layer (saved in admin_flood_hotspots), shown together with the built-in hotspots.',
    model: AdminFloodHotspot,
    geoField: 'geo',
    uniqueKey: 'hotspotId',
    fields: [
      { key: 'hotspotId', label: 'Hotspot ID', type: 'string', required: true, aliases: ['id', 'hotspot_id'] },
      { key: 'location', label: 'Location name', type: 'string', required: true, aliases: ['name'] },
      LAT,
      LNG,
      { key: 'zone', label: 'Zone', type: 'string' },
      { key: 'vulnerabilityLevel', label: 'Vulnerability level', type: 'enum', options: ['High', 'Medium', 'Low'], aliases: ['vulnerability_level', 'vulnerability'] },
      { key: 'vulnerabilityMeasure', label: 'Vulnerability measure', type: 'string', aliases: ['vulnerability_measure'] },
      { key: 'remarks', label: 'Remarks', type: 'string' },
    ],
  },
  funding: {
    label: 'Funding commitments',
    description: 'Funding received for BGG interventions, usually reported by the consultant. Each row is one commitment for one intervention. The project pages show how much is funded, and fully funded assets can no longer be selected.',
    model: Funding,
    uniqueKey: 'commitment_id',
    fields: [
      { key: 'commitment_id', label: 'Commitment ID', type: 'string', required: true, aliases: ['id', 'commitment'] },
      { key: 'intervention_id', label: 'Intervention ID', type: 'string', required: true, aliases: ['intervention', 'asset_id'] },
      { key: 'funder_name', label: 'Funder name', type: 'string', required: true, aliases: ['funder'] },
      { key: 'amount', label: 'Amount (₹)', type: 'number', required: true, aliases: ['amount_inr', 'amount_rs'] },
      { key: 'status', label: 'Status', type: 'enum', options: ['committed', 'received', 'completed'] },
      { key: 'date', label: 'Date', type: 'string', aliases: ['commitment_date'] },
      { key: 'funder_email', label: 'Funder email', type: 'string', aliases: ['email'] },
      { key: 'source', label: 'Reported by', type: 'string', aliases: ['consultant', 'reported_by'] },
      { key: 'notes', label: 'Notes', type: 'string' },
    ],
    // Every row must point at an intervention that exists; its site_id is filled in from it
    resolve: async (items) => {
      const ids = [...new Set(items.map(({ doc }) => doc.intervention_id))];
      const found = await Intervention.find({ intervention_id: { $in: ids } }).select('intervention_id site_id').lean();
      const siteOf = new Map(found.map((iv) => [iv.intervention_id, iv.site_id || null]));
      return items.map(({ doc }) => {
        if (!siteOf.has(doc.intervention_id)) return `Intervention ID "${doc.intervention_id}" does not exist`;
        if (!(doc.amount > 0)) return 'Amount must be more than 0';
        doc.site_id = siteOf.get(doc.intervention_id);
        return null;
      });
    },
  },
};
const normKey = (k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
/** Validate and convert one raw record into a document for the layer's model. */
const normalizeRecord = (layer, raw) => {
  const errors = [];
  const doc = {};
  const lookup = {};
  Object.entries(raw || {}).forEach(([k, v]) => { lookup[normKey(k)] = v; });

  for (const field of layer.fields) {
    const names = [field.key, ...(field.aliases || [])].map(normKey);
    const found = names.find((n) => lookup[n] !== undefined && lookup[n] !== null && String(lookup[n]).trim() !== '');
    const value = found === undefined ? undefined : lookup[found];

    if (value === undefined) {
      if (field.required) errors.push(`${field.label} is required`);
      continue;
    }

    if (field.type === 'number') {
      const num = typeof value === 'number' ? value : Number(String(value).replace(/[₹,\s]/g, ''));
      if (Number.isNaN(num)) {
        errors.push(`${field.label} must be a number`);
        continue;
      }
      doc[field.key] = num;
    } else if (field.type === 'enum') {
      const match = field.options.find((o) => o.toLowerCase() === String(value).trim().toLowerCase());
      if (!match) {
        errors.push(`${field.label} must be one of: ${field.options.join(', ')}`);
        continue;
      }
      doc[field.key] = match;
    } else {
      doc[field.key] = String(value).trim();
    }
  }

  if (doc.latitude !== undefined && (doc.latitude < -90 || doc.latitude > 90)) errors.push('Latitude must be between -90 and 90');
  if (doc.longitude !== undefined && (doc.longitude < -180 || doc.longitude > 180)) errors.push('Longitude must be between -180 and 180');
  if (doc.latitude !== undefined && doc.longitude !== undefined) {
    doc[layer.geoField] = { type: 'Point', coordinates: [doc.longitude, doc.latitude] };
  }

  return { doc, errors };
};
const describeLayers = async () =>
  Promise.all(
    Object.entries(LAYERS).map(async ([id, layer]) => ({
      id,
      label: layer.label,
      description: layer.description,
      uniqueKey: layer.uniqueKey,
      fields: layer.fields.map(({ key, label, type, required, options }) => ({ key, label, type, required: !!required, options })),
      count: await layer.model.estimatedDocumentCount(),
    }))
  );

// ── GET /api/admin/layers ───────────────────────────────────────────────────
adminRouter.get('/layers', listLayers);

// ─── Data layers ───────────────────────────────────────────────────────────

// GET /api/admin/layers
async function listLayers(req, res) {
  try {
    res.json(await describeLayers());
  } catch (error) {
    res.status(500).json({ message: 'Server error listing layers' });
  }
}

// ── POST /api/admin/layers/:layer/import ────────────────────────────────────
adminRouter.post('/layers/:layer/import', importLayer);

// POST /api/admin/layers/:layer/import  { records: [...], dryRun, source }
async function importLayer(req, res) {
  try {
    const layer = LAYERS[req.params.layer];
    if (!layer) return res.status(404).json({ message: 'Unknown layer' });

    const { records, dryRun = false, source = 'json' } = req.body || {};
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ message: 'No records to import' });
    }
    if (records.length > MAX_IMPORT_ROWS) {
      return res.status(400).json({ message: `Import at most ${MAX_IMPORT_ROWS} rows at a time` });
    }

    const valid = [];
    const validRows = [];
    const invalid = [];
    const seenKeys = new Set();
    records.forEach((raw, i) => {
      const { doc, errors } = normalizeRecord(layer, raw);
      if (layer.uniqueKey && doc[layer.uniqueKey]) {
        if (seenKeys.has(doc[layer.uniqueKey])) errors.push(`Duplicate ${layer.uniqueKey} "${doc[layer.uniqueKey]}" in this file`);
        seenKeys.add(doc[layer.uniqueKey]);
      }
      if (errors.length) invalid.push({ row: i + 1, errors });
      else {
        valid.push(doc);
        validRows.push(i + 1);
      }
    });

    // Layer-specific checks that need the database (e.g. funding must point at a real intervention)
    if (layer.resolve && valid.length) {
      const problems = await layer.resolve(valid.map((doc, i) => ({ doc, row: validRows[i] })));
      const keep = problems.map((problem, i) => {
        if (problem) invalid.push({ row: validRows[i], errors: [problem] });
        return !problem;
      });
      const keptDocs = valid.filter((_, i) => keep[i]);
      const keptRows = validRows.filter((_, i) => keep[i]);
      valid.splice(0, valid.length, ...keptDocs);
      validRows.splice(0, validRows.length, ...keptRows);
      invalid.sort((a, b) => a.row - b.row);
    }

    if (dryRun) {
      let existing = 0;
      if (layer.uniqueKey) {
        const keys = valid.map((d) => d[layer.uniqueKey]).filter(Boolean);
        existing = keys.length ? await layer.model.countDocuments({ [layer.uniqueKey]: { $in: keys } }) : 0;
      }
      return res.json({ total: records.length, valid: valid.length, invalid, willUpdate: existing, preview: valid.slice(0, 5) });
    }

    if (valid.length === 0) {
      return res.status(400).json({ message: 'No valid rows to import', invalid });
    }

    let inserted = 0;
    let updated = 0;
    const items = valid.map((doc, i) => ({ doc, row: validRows[i] }));
    const keyed = layer.uniqueKey ? items.filter((it) => it.doc[layer.uniqueKey]) : [];
    const unkeyed = layer.uniqueKey ? items.filter((it) => !it.doc[layer.uniqueKey]) : items;
    // With ordered: false the database saves every row it can; rows it rejects are reported, not fatal
    const rejected = (err, batch) => {
      if (!Array.isArray(err?.writeErrors)) throw err;
      err.writeErrors.forEach((we) => {
        invalid.push({ row: batch[we.index]?.row, errors: [`Could not be saved: ${we.errmsg || we.err?.errmsg || 'database error'}`] });
      });
    };

    if (keyed.length) {
      const ops = keyed.map(({ doc }) => ({
        updateOne: { filter: { [layer.uniqueKey]: doc[layer.uniqueKey] }, update: { $set: doc }, upsert: true },
      }));
      let result;
      try {
        result = await layer.model.bulkWrite(ops, { ordered: false });
      } catch (err) {
        rejected(err, keyed);
        result = err.result || {};
      }
      inserted += result.upsertedCount || 0;
      updated += result.matchedCount || 0;
    }
    if (unkeyed.length) {
      try {
        const docs = await layer.model.insertMany(unkeyed.map((it) => it.doc), { ordered: false });
        inserted += docs.length;
      } catch (err) {
        rejected(err, unkeyed);
        inserted += err.insertedDocs?.length || 0;
      }
    }
    invalid.sort((a, b) => a.row - b.row);

    await logAudit(req, {
      action: records.length === 1 ? 'layer.add_record' : 'layer.import',
      targetType: 'layer',
      targetId: req.params.layer,
      targetLabel: layer.label,
      changes: {
        source,
        rows: records.length,
        inserted,
        updated,
        failed: invalid.length,
        sample: valid.slice(0, 3).map((d) => d[layer.uniqueKey] || d.name || d.projName || d.wellName || d.location),
        ...(req.params.layer === 'funding' ? { totalAmount: valid.reduce((sum, d) => sum + (d.amount || 0), 0) } : {}),
      },
    });

    res.json({ inserted, updated, invalid });
  } catch (error) {
    console.error('Layer import error:', error);
    res.status(500).json({ message: 'Server error importing data', error: error.message });
  }
}


// ════════════════════════════════════════════════════════════════════════════
// FLOOD HOTSPOTS  /api/flood-hotspots
// Admin-added hotspots (admin_flood_hotspots), public
// ════════════════════════════════════════════════════════════════════════════


// ── GET /api/flood-hotspots ─────────────────────────────────────────────────
app.get('/api/flood-hotspots', getFloodHotspots);

// GET /api/flood-hotspots (public)
async function getFloodHotspots(req, res) {
  try {
    res.json(await AdminFloodHotspot.find().lean());
  } catch (error) {
    res.status(500).json({ message: 'Server error fetching flood hotspots' });
  }
}


// ════════════════════════════════════════════════════════════════════════════
// CONTACT  /api/contact
// ════════════════════════════════════════════════════════════════════════════

const contactRouter = express.Router();
app.use('/api/contact', contactRouter);

// ── POST /api/contact/consultant-interest ───────────────────────────────────
const interestLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many interest emails. Please try again in an hour.' },
});

contactRouter.post('/consultant-interest', protect, interestLimiter, sendConsultantInterest);

const clip = (value, max = 300) => String(value ?? '').trim().slice(0, max);

// @desc    Email a consultant that the signed-in user wants to engage them on a project
// @route   POST /api/contact/consultant-interest  { agencyId, project: { id, name, location, cost }, message }
async function sendConsultantInterest(req, res) {
  try {
    const { agencyId, project = {}, message } = req.body || {};
    const consultant = consultantById(agencyId);
    if (!consultant) return res.status(404).json({ message: 'Unknown consultant' });
    if (!consultant.email) {
      return res.status(422).json({ code: 'NO_EMAIL', message: `${consultant.name} has no email address on file yet.` });
    }
    const projectName = clip(project.name, 200);
    if (!projectName) return res.status(400).json({ message: 'Project name is required' });

    const user = req.user;
    const sender = `${user.name}${user.organization ? `, ${user.organization}` : ''}`;
    const sent = await sendEmail({
      to: consultant.email,
      replyTo: user.email,
      subject: `Funder interest in ${projectName}`,
      content: {
        heading: `New interest in ${projectName}`,
        intro: `${sender} is interested in engaging with ${consultant.name} on ${projectName}. Reply to this email to reach them directly.`,
        rows: [
          ['Name', user.name],
          ['Email', user.email],
          ['Role', user.role],
          ['Organization', user.organization],
          ['Funder type', user.userType],
          ['Phone', user.phone],
          ['Project', projectName],
          ['Project ID', clip(project.id, 120)],
          ['Location', clip(project.location)],
          ['Cost', clip(project.cost, 60)],
          ['Message', clip(message, 1000)],
        ],
        footer: 'Sent from the Climate Solutions platform.',
      },
    });
    if (!sent.ok) return res.status(503).json({ message: sent.message });

    await logAudit(req, {
      action: 'consultant.interest',
      targetType: 'consultant',
      targetId: agencyId,
      targetLabel: consultant.name,
      changes: { project: projectName, from: user.email },
    });
    res.json({ message: `Interest sent to ${consultant.name}. They can reply to ${user.email}.` });
  } catch (error) {
    console.error('Consultant interest error:', error);
    res.status(500).json({ message: 'Server error sending your interest' });
  }
}


// ════════════════════════════════════════════════════════════════════════════
// ANALYTICS  /api/analytics
// Existing interventions (projects) and wells, with summaries
// ════════════════════════════════════════════════════════════════════════════

const analyticsRouter = express.Router();
app.use('/api/analytics', analyticsRouter);

// ── GET /api/analytics/overview ─────────────────────────────────────────────
analyticsRouter.get('/overview', getOverviewSummary);

// 1. GET /api/analytics/summary
// Returns high-level counters and distributions
async function getOverviewSummary(req, res) {
  console.log('📈 getOverviewSummary called');
  try {
    const totalProjects = await Project.countDocuments();
    const totalWells = await Well.countDocuments();

    // Group Projects by Status
    const projectStatusBreakdown = await Project.aggregate([
      {
        $group: {
          _id: { $toLower: { $trim: { input: '$status' } } },
          count: { $sum: 1 }
        }
      }
    ]);

    // Group Wells by Type (normalized key)
    const wellTypeBreakdown = await Well.aggregate([
      {
        $group: {
          _id: { $toLower: { $trim: { input: '$wellType' } } },
          count: { $sum: 1 }
        }
      }
    ]);

    res.json({
      totalProjects,
      totalWells,
      projectStatusBreakdown: projectStatusBreakdown.map(item => ({
        status: item._id || 'unknown',
        count: item.count
      })),
      wellTypeBreakdown: wellTypeBreakdown.map(item => ({
        type: item._id || 'unknown',
        count: item.count
      }))
    });
  } catch (err) {
    console.error('🚨 Error generating overview summary:', err);
    res.status(500).json({ message: 'Failed to fetch overview metrics', error: err.message });
  }
}

// ── GET /api/analytics/corporation ──────────────────────────────────────────
analyticsRouter.get('/corporation', getCorporationSummary);

// 2. GET /api/analytics/corporation-summary
// Replicates the "Count by GBA Region/Corporation" chart
async function getCorporationSummary(req, res) {
  console.log('🏢 getCorporationSummary called');
  try {
    // Aggregate projects per Corporation
    const projectCounts = await Project.aggregate([
      { $match: { corporation: { $ne: '' } } },
      {
        $group: {
          _id: '$corporation',
          projectsCount: { $sum: 1 }
        }
      }
    ]);

    // Aggregate wells per Corporation
    const wellCounts = await Well.aggregate([
      { $match: { corporation: { $ne: '' } } },
      {
        $group: {
          _id: '$corporation',
          wellsCount: { $sum: 1 }
        }
      }
    ]);

    // Merge results
    const corporationMap = {};

    projectCounts.forEach(p => {
      corporationMap[p._id] = { corporation: p._id, projectsCount: p.projectsCount, wellsCount: 0 };
    });

    wellCounts.forEach(w => {
      if (corporationMap[w._id]) {
        corporationMap[w._id].wellsCount = w.wellsCount;
      } else {
        corporationMap[w._id] = { corporation: w._id, projectsCount: 0, wellsCount: w.wellsCount };
      }
    });

    res.json(Object.values(corporationMap));
  } catch (err) {
    console.error('🚨 Error generating corporation summary:', err);
    res.status(500).json({ message: 'Failed to fetch corporation metrics', error: err.message });
  }
}

// ── GET /api/analytics/ward ─────────────────────────────────────────────────
analyticsRouter.get('/ward', getWardSummary);

// 3. GET /api/analytics/ward-summary
// Group by wardName for detailed table and bar chart views
async function getWardSummary(req, res) {
  console.log('🗺️ getWardSummary called');
  try {
    const projectWards = await Project.aggregate([
      { $match: { wardName: { $ne: '' } } },
      {
        $group: {
          _id: '$wardName',
          projectsCount: { $sum: 1 }
        }
      }
    ]);

    const wellWards = await Well.aggregate([
      { $match: { wardName: { $ne: '' } } },
      {
        $group: {
          _id: '$wardName',
          wellsCount: { $sum: 1 }
        }
      }
    ]);

    const wardMap = {};

    projectWards.forEach(p => {
      wardMap[p._id] = { wardName: p._id, projectsCount: p.projectsCount, wellsCount: 0 };
    });

    wellWards.forEach(w => {
      if (wardMap[w._id]) {
        wardMap[w._id].wellsCount = w.wellsCount;
      } else {
        wardMap[w._id] = { wardName: w._id, projectsCount: 0, wellsCount: w.wellsCount };
      }
    });

    res.json(Object.values(wardMap));
  } catch (err) {
    console.error('🚨 Error generating ward summary:', err);
    res.status(500).json({ message: 'Failed to fetch ward metrics', error: err.message });
  }
}

// ── GET /api/analytics/projects ─────────────────────────────────────────────
analyticsRouter.get('/projects', getProjectsList);

async function getProjectsList(req, res) {
  console.log('📋 getProjectsList called');
  try {
    const projects = await Project.find({});
    res.json(projects);
  } catch (err) {
    console.error('🚨 Error fetching projects list:', err);
    res.status(500).json({ message: 'Failed to fetch projects list', error: err.message });
  }
}

// ── GET /api/analytics/wells ────────────────────────────────────────────────
analyticsRouter.get('/wells', getWellsList);

async function getWellsList(req, res) {
  console.log('📋 getWellsList called');
  try {
    const wells = await Well.find({});
    res.json(wells);
  } catch (err) {
    console.error('🚨 Error fetching wells list:', err);
    res.status(500).json({ message: 'Failed to fetch wells list', error: err.message });
  }
}


// ════════════════════════════════════════════════════════════════════════════
// SITES  /api/sites
// City-wide BGG projects with their interventions and funding
// ════════════════════════════════════════════════════════════════════════════

const sitesRouter = express.Router();
app.use('/api/sites', sitesRouter);

// Adds `funding: [{ funder_name, amount, status }]` (amount in rupees) to each intervention.
// Funder emails and notes stay private.
const withFunding = async (interventions) => {
  const ids = interventions.map((iv) => iv.intervention_id);
  const rows = await Funding.find({ intervention_id: { $in: ids } })
    .select('intervention_id funder_name amount status')
    .lean();
  const byIntervention = {};
  rows.forEach(({ intervention_id, funder_name, amount, status }) => {
    (byIntervention[intervention_id] ||= []).push({ funder_name, amount, status });
  });
  return interventions.map((iv) => ({ ...iv, funding: byIntervention[iv.intervention_id] || [] }));
};

// ── GET /api/sites ──────────────────────────────────────────────────────────
sitesRouter.get('/', getAllSites);

/**
 * GET /api/sites
 * Returns all SiteProject documents with their linked interventions embedded.
 */
async function getAllSites(req, res) {
  try {
    const sites = await SiteProject.find({}).lean();

    // Embed interventions for each site
    const siteIds = sites.map(s => s.site_id);
    const interventions = await withFunding(await Intervention.find({ site_id: { $in: siteIds } }).lean());

    // Group interventions by site_id
    const bySite = {};
    interventions.forEach(iv => {
      if (!bySite[iv.site_id]) bySite[iv.site_id] = [];
      bySite[iv.site_id].push(iv);
    });

    const sitesWithInterventions = sites.map(s => ({
      ...s,
      interventions: bySite[s.site_id] || [],
    }));

    res.json(sitesWithInterventions);
  } catch (err) {
    console.error('GET /api/sites error:', err);
    res.status(500).json({ error: 'Failed to fetch sites' });
  }
}

// ── GET /api/sites/:site_id ─────────────────────────────────────────────────
sitesRouter.get('/:site_id', getSiteById);

/**
 * GET /api/sites/:site_id
 * Returns one SiteProject with its interventions embedded.
 */
async function getSiteById(req, res) {
  try {
    const site = await SiteProject.findOne({ site_id: req.params.site_id }).lean();
    if (!site) return res.status(404).json({ error: 'Site not found' });

    const interventions = await withFunding(await Intervention.find({ site_id: req.params.site_id }).lean());
    res.json({ ...site, interventions });
  } catch (err) {
    console.error('GET /api/sites/:site_id error:', err);
    res.status(500).json({ error: 'Failed to fetch site' });
  }
}


// ════════════════════════════════════════════════════════════════════════════
// PROJECT SUBMISSIONS  /api/project-submissions
// Consultants register projects; admins review and approve them
// ════════════════════════════════════════════════════════════════════════════

const submissionsRouter = express.Router();
app.use('/api/project-submissions', submissionsRouter);

/**
 * Helper to generate a clean site_id slug
 */
const generateSiteId = (name, id) => {
  const base = (name || 'project')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  const suffix = id ? id.toString().slice(-6) : Date.now().toString(36);
  return `${base}_${suffix}`;
};

// ── POST /api/project-submissions ───────────────────────────────────────────
submissionsRouter.post('/', protect, submitProject);

/**
 * POST /api/project-submissions
 * Consultant submits a project for administrative review.
 */
async function submitProject(req, res) {
  try {
    const {
      name,
      type,
      latitude,
      longitude,
      ward,
      bbmp_zone,
      watershed,
      implementing_agency,
      implementation_partners,
      project_start_year,
      project_end_year,
      current_stage,
      total_cost,
      pre_intervention_issues,
      context,
      site_level_impact,
      subcatchment_level_impact,
      image_url,
      images,
      documents,
    } = req.body;

    if (!name || name.trim() === '') {
      return res.status(400).json({ message: 'Project name is required' });
    }

    const lat = parseFloat(latitude);
    const lng = parseFloat(longitude);

    if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ message: 'Valid latitude and longitude coordinates are required' });
    }

    const submission = await ProjectSubmission.create({
      name: name.trim(),
      type: ['lake', 'park', 'stormdrain', 'campus', 'other'].includes(type) ? type : 'park',
      latitude: lat,
      longitude: lng,
      location: {
        type: 'Point',
        coordinates: [lng, lat],
      },
      ward: ward || '',
      bbmp_zone: bbmp_zone || '',
      watershed: watershed || '',
      implementing_agency: implementing_agency || req.user?.organization || req.user?.name || '',
      implementation_partners: implementation_partners || '',
      project_start_year: project_start_year || '',
      project_end_year: project_end_year || '',
      current_stage: current_stage || 'Proposed',
      total_cost: total_cost || '',
      pre_intervention_issues: pre_intervention_issues || '',
      context: context || '',
      site_level_impact: site_level_impact || '',
      subcatchment_level_impact: subcatchment_level_impact || '',
      image_url: image_url || '',
      images: Array.isArray(images) ? images : [],
      documents: Array.isArray(documents) ? documents : [],

      // Submitter metadata
      submittedBy: req.user._id,
      submitterName: req.user.name || '',
      submitterEmail: req.user.email || '',
      submitterRole: req.user.role || '',
      submitterOrg: req.user.organization || '',
      status: 'pending_review',
    });

    res.status(201).json({
      success: true,
      message: 'Project submitted successfully for admin review.',
      submission,
    });
  } catch (err) {
    console.error('submitProject error:', err);
    res.status(500).json({ message: err.message || 'Failed to submit project' });
  }
}

// ── GET /api/project-submissions/my ─────────────────────────────────────────
submissionsRouter.get('/my', protect, getMySubmissions);

/**
 * GET /api/project-submissions/my
 * Consultant fetches their own submissions.
 */
async function getMySubmissions(req, res) {
  try {
    const submissions = await ProjectSubmission.find({ submittedBy: req.user._id })
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      submissions,
    });
  } catch (err) {
    console.error('getMySubmissions error:', err);
    res.status(500).json({ message: 'Failed to retrieve submissions' });
  }
}

// ── PUT /api/project-submissions/:id ────────────────────────────────────────
submissionsRouter.put('/:id', protect, updateProject);

/**
 * PUT /api/project-submissions/:id
 * Consultant updates their submitted project (e.g. following admin suggestion).
 */
async function updateProject(req, res) {
  try {
    const { id } = req.params;
    const submission = await ProjectSubmission.findById(id);

    if (!submission) {
      return res.status(404).json({ message: 'Submission not found' });
    }

    const isOwner = submission.submittedBy && submission.submittedBy.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'Admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Unauthorized to edit this project' });
    }

    if (submission.status === 'rejected') {
      return res.status(400).json({ message: 'Rejected projects cannot be edited. You can only view details.' });
    }

    const {
      name,
      type,
      latitude,
      longitude,
      ward,
      bbmp_zone,
      watershed,
      implementing_agency,
      implementation_partners,
      project_start_year,
      project_end_year,
      current_stage,
      total_cost,
      pre_intervention_issues,
      context,
      site_level_impact,
      subcatchment_level_impact,
      image_url,
      images,
      documents,
      updateNote,
    } = req.body;

    if (name && name.trim()) submission.name = name.trim();
    if (type) submission.type = ['lake', 'park', 'stormdrain', 'campus', 'other'].includes(type) ? type : submission.type;

    if (latitude !== undefined && longitude !== undefined) {
      const lat = parseFloat(latitude);
      const lng = parseFloat(longitude);
      if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        submission.latitude = lat;
        submission.longitude = lng;
        submission.location = { type: 'Point', coordinates: [lng, lat] };
      }
    }

    if (ward !== undefined) submission.ward = ward;
    if (bbmp_zone !== undefined) submission.bbmp_zone = bbmp_zone;
    if (watershed !== undefined) submission.watershed = watershed;
    if (implementing_agency !== undefined) submission.implementing_agency = implementing_agency;
    if (implementation_partners !== undefined) submission.implementation_partners = implementation_partners;
    if (project_start_year !== undefined) submission.project_start_year = project_start_year;
    if (project_end_year !== undefined) submission.project_end_year = project_end_year;
    if (current_stage !== undefined) submission.current_stage = current_stage;
    if (total_cost !== undefined) submission.total_cost = total_cost;
    if (pre_intervention_issues !== undefined) submission.pre_intervention_issues = pre_intervention_issues;
    if (context !== undefined) submission.context = context;
    if (site_level_impact !== undefined) submission.site_level_impact = site_level_impact;
    if (subcatchment_level_impact !== undefined) submission.subcatchment_level_impact = subcatchment_level_impact;
    if (image_url !== undefined) submission.image_url = image_url;
    if (Array.isArray(images)) submission.images = images;
    if (Array.isArray(documents)) submission.documents = documents;

    // Resubmitted back to pending review queue
    submission.status = 'pending_review';
    submission.updatedAfterSuggestion = true;
    const noteText = updateNote && updateNote.trim() ? updateNote.trim() : 'Updated as per suggestions';
    submission.updateNote = noteText;

    if (Array.isArray(submission.suggestionsHistory) && submission.suggestionsHistory.length > 0) {
      const last = submission.suggestionsHistory[submission.suggestionsHistory.length - 1];
      if (last && !last.respondedAt) {
        last.respondedAt = new Date();
        last.updateNote = noteText;
      }
    }

    await submission.save();

    await logAudit(req, {
      action: 'project.update',
      targetType: 'project',
      targetId: String(submission._id),
      targetLabel: submission.name,
      changes: { updateNote: noteText },
    });

    res.json({
      success: true,
      message: 'Project updated and resubmitted for admin review.',
      submission,
    });
  } catch (err) {
    console.error('updateProject error:', err);
    res.status(500).json({ message: err.message || 'Failed to update project' });
  }
}

// ── GET /api/project-submissions/admin  (admin) ─────────────────────────────
submissionsRouter.get('/admin', protect, admin, getAdminSubmissions);

/**
 * GET /api/project-submissions/admin
 * Admin lists all submissions with status counts.
 */
async function getAdminSubmissions(req, res) {
  try {
    const { status, search } = req.query;
    const filter = {};

    if (status && ['pending_review', 'approved', 'rejected', 'changes_requested'].includes(status)) {
      filter.status = status;
    }

    if (search && search.trim() !== '') {
      filter.$or = [
        { name: { $regex: search.trim(), $options: 'i' } },
        { submitterName: { $regex: search.trim(), $options: 'i' } },
        { submitterEmail: { $regex: search.trim(), $options: 'i' } },
        { ward: { $regex: search.trim(), $options: 'i' } },
      ];
    }

    const [submissions, pendingCount, approvedCount, rejectedCount, changesRequestedCount, totalCount] = await Promise.all([
      ProjectSubmission.find(filter).sort({ createdAt: -1 }).lean(),
      ProjectSubmission.countDocuments({ status: 'pending_review' }),
      ProjectSubmission.countDocuments({ status: 'approved' }),
      ProjectSubmission.countDocuments({ status: 'rejected' }),
      ProjectSubmission.countDocuments({ status: 'changes_requested' }),
      ProjectSubmission.countDocuments({}),
    ]);

    res.json({
      success: true,
      submissions,
      counts: {
        pending: pendingCount,
        approved: approvedCount,
        rejected: rejectedCount,
        changes_requested: changesRequestedCount,
        total: totalCount,
      },
    });
  } catch (err) {
    console.error('getAdminSubmissions error:', err);
    res.status(500).json({ message: 'Failed to fetch project submissions' });
  }
}

// ── POST /api/project-submissions/admin/:id/approve  (admin) ────────────────
submissionsRouter.post('/admin/:id/approve', protect, admin, approveSubmission);

/**
 * POST /api/project-submissions/:id/approve
 * Admin approves a submission and lands it onto the chosen layer.
 */
async function approveSubmission(req, res) {
  try {
    const { id } = req.params;
    const { targetLayer = 'bgg_sites', adminNotes = '' } = req.body;

    const submission = await ProjectSubmission.findById(id);
    if (!submission) {
      return res.status(404).json({ message: 'Submission not found' });
    }

    let approvedSiteId = submission.approvedSiteId;

    if (targetLayer === 'bgg_sites') {
      const siteId = approvedSiteId || generateSiteId(submission.name, submission._id);
      const siteType = ['lake', 'park', 'stormdrain', 'campus'].includes(submission.type)
        ? submission.type
        : 'park';

      // Insert or update SiteProject
      const sitePayload = {
        site_id: siteId,
        type: siteType,
        name: submission.name,
        ward: submission.ward,
        bbmp_zone: submission.bbmp_zone,
        watershed: submission.watershed,
        latitude: submission.latitude,
        longitude: submission.longitude,
        location: {
          type: 'Point',
          coordinates: [submission.longitude, submission.latitude],
        },
        implementing_agency: submission.implementing_agency || submission.submitterOrg || submission.submitterName,
        implementation_partners: submission.implementation_partners,
        project_start_year: submission.project_start_year,
        project_end_year: submission.project_end_year,
        current_stage: submission.current_stage || 'Approved',
        total_cost: submission.total_cost,
        pre_intervention_issues: submission.pre_intervention_issues,
        context: submission.context,
        site_level_impact: submission.site_level_impact,
        subcatchment_level_impact: submission.subcatchment_level_impact,
        image_url: submission.image_url,
        images: submission.images || [],
      };

      await SiteProject.findOneAndUpdate(
        { site_id: siteId },
        { $set: sitePayload },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );

      approvedSiteId = siteId;
    } else if (targetLayer === 'existing_interventions') {
      // Land in Project (Existing Interventions) collection
      const projPayload = {
        projName: submission.name,
        latitude: submission.latitude,
        longitude: submission.longitude,
        location: {
          type: 'Point',
          coordinates: [submission.longitude, submission.latitude],
        },
        status: submission.current_stage || 'Approved',
        budget: submission.total_cost,
        timeline: `${submission.project_start_year || ''} - ${submission.project_end_year || 'Present'}`,
        projLead: submission.implementing_agency || submission.submitterOrg || submission.submitterName,
        stakeholders: submission.implementation_partners,
        tags: submission.type,
        wardName: submission.ward,
        corporation: submission.bbmp_zone,
        areaCatchment: submission.watershed,
        mediaLink: submission.image_url,
      };

      const proj = await Project.create(projPayload);
      approvedSiteId = proj._id.toString();
    }

    submission.status = 'approved';
    submission.assignedLayer = targetLayer;
    submission.approvedSiteId = approvedSiteId;
    submission.reviewedBy = req.user._id;
    submission.reviewedAt = new Date();
    submission.adminNotes = adminNotes;
    submission.updatedAfterSuggestion = false;
    await submission.save();

    await logAudit(req, {
      action: 'project.approve',
      targetType: 'project',
      targetId: String(submission._id),
      targetLabel: submission.name,
      changes: {
        assignedLayer: targetLayer,
        approvedSiteId,
        adminNotes,
      },
    });

    res.json({
      success: true,
      message: `Project accepted and published to ${targetLayer === 'bgg_sites' ? 'City-Wide BGG Projects' : 'Existing Interventions'}.`,
      submission,
    });
  } catch (err) {
    console.error('approveSubmission error:', err);
    res.status(500).json({ message: err.message || 'Failed to accept project' });
  }
}

// ── POST /api/project-submissions/admin/:id/reject  (admin) ─────────────────
submissionsRouter.post('/admin/:id/reject', protect, admin, rejectSubmission);

/**
 * POST /api/project-submissions/:id/reject
 * Admin rejects a submission.
 */
async function rejectSubmission(req, res) {
  try {
    const { id } = req.params;
    const { reason = '' } = req.body;

    const submission = await ProjectSubmission.findById(id);
    if (!submission) {
      return res.status(404).json({ message: 'Submission not found' });
    }

    submission.status = 'rejected';
    submission.adminNotes = reason || 'Rejected';
    submission.reviewedBy = req.user._id;
    submission.reviewedAt = new Date();
    submission.updatedAfterSuggestion = false;
    await submission.save();

    await logAudit(req, {
      action: 'project.reject',
      targetType: 'project',
      targetId: String(submission._id),
      targetLabel: submission.name,
      changes: { reason },
    });

    res.json({
      success: true,
      message: 'Project submission has been rejected.',
      submission,
    });
  } catch (err) {
    console.error('rejectSubmission error:', err);
    res.status(500).json({ message: 'Failed to reject project' });
  }
}

// ── POST /api/project-submissions/admin/:id/suggest  (admin) ────────────────
submissionsRouter.post('/admin/:id/suggest', protect, admin, suggestImprovement);

/**
 * POST /api/project-submissions/admin/:id/suggest
 * Admin sends a suggestion for improvement to the consultant.
 */
async function suggestImprovement(req, res) {
  try {
    const { id } = req.params;
    const { suggestion = '' } = req.body;

    if (!suggestion || !suggestion.trim()) {
      return res.status(400).json({ message: 'Please enter a suggestion for improvement.' });
    }

    const submission = await ProjectSubmission.findById(id);
    if (!submission) {
      return res.status(404).json({ message: 'Submission not found' });
    }

    submission.status = 'changes_requested';
    submission.suggestion = suggestion.trim();
    submission.suggestedAt = new Date();
    submission.updatedAfterSuggestion = false;
    submission.updateNote = '';
    submission.reviewedBy = req.user._id;
    submission.reviewedAt = new Date();

    if (!Array.isArray(submission.suggestionsHistory)) {
      submission.suggestionsHistory = [];
    }
    submission.suggestionsHistory.push({
      suggestion: suggestion.trim(),
      suggestedAt: new Date(),
    });

    await submission.save();

    await logAudit(req, {
      action: 'project.suggest',
      targetType: 'project',
      targetId: String(submission._id),
      targetLabel: submission.name,
      changes: { suggestion: suggestion.trim() },
    });

    res.json({
      success: true,
      message: 'Suggestion sent to the consultant.',
      submission,
    });
  } catch (err) {
    console.error('suggestImprovement error:', err);
    res.status(500).json({ message: err.message || 'Failed to send suggestion' });
  }
}


// ════════════════════════════════════════════════════════════════════════════
// MAP LAYERS  /api/layers
// One MongoDB collection per layer, filled by scripts/seedLayers.js
// ════════════════════════════════════════════════════════════════════════════

const layersRouter = express.Router();
app.use('/api/layers', layersRouter);

// Layers only change when scripts/seedLayers.js runs, so keep each one in memory
// for a few minutes instead of reading thousands of documents on every request.
const LAYER_CACHE_MS = 5 * 60 * 1000;
const layerCache = new Map(); // name → { at, body }

// ── GET /api/layers  → names of the available layers ────────────────────────
layersRouter.get('/', (req, res) => {
  res.json(Object.keys(LAYER_MODELS));
});

// ── GET /api/layers/:name  → the layer as GeoJSON (public) ──────────────────
layersRouter.get('/:name', async (req, res) => {
  const { name } = req.params;
  const Model = LAYER_MODELS[name];
  if (!Model) return res.status(404).json({ message: `Unknown layer "${name}"` });

  try {
    const hit = layerCache.get(name);
    if (!hit || Date.now() - hit.at > LAYER_CACHE_MS) {
      const docs = await Model.find({}, { _id: 0, properties: 1, geometry: 1 })
        .sort({ featureIndex: 1 })
        .lean();
      const body = JSON.stringify({
        type: 'FeatureCollection',
        name,
        features: docs.map((d) => ({ type: 'Feature', properties: d.properties || {}, geometry: d.geometry })),
      });
      layerCache.set(name, { at: Date.now(), body });
    }
    res.set('Cache-Control', 'public, max-age=300');
    res.type('application/json').send(layerCache.get(name).body);
  } catch (error) {
    console.error(`Failed to load layer ${name}:`, error.message);
    res.status(500).json({ message: `Server error loading layer "${name}"` });
  }
});

/**
 * Prints how many features each map layer table has, once at startup.
 * Shows in backend.log on the servers, so you can check a deploy seeded them.
 */
const logLayerCounts = async () => {
  try {
    const rows = await Promise.all(
      Object.entries(LAYER_MODELS).map(async ([name, Model]) => [name, await Model.estimatedDocumentCount()]),
    );
    const empty = rows.filter(([, n]) => n === 0).map(([name]) => name);
    console.log(`[layers] ${rows.map(([name, n]) => `${name}=${n}`).join(', ')}`);
    if (empty.length) {
      console.warn(`[layers] ⚠️ EMPTY: ${empty.join(', ')} — run "npm run seed:layers" for this database`);
    } else {
      console.log('[layers] ✅ all map layers have data');
    }
  } catch (err) {
    console.warn('[layers] could not count map layers:', err.message);
  }
};


// ════════════════════════════════════════════════════════════════════════════
// DESIGN CALCULATOR  /api/design-calculator
// Runoff = coefficient × drainage area × rainfall
// ════════════════════════════════════════════════════════════════════════════

const calculatorRouter = express.Router();
app.use('/api/design-calculator', calculatorRouter);

const designCalculatorData = require('./src/data/designCalculator.json');

const rainEventsById = new Map(designCalculatorData.rainEvents.map((event) => [event.id, event]));

const catchmentsByFid = new Map(designCalculatorData.catchments.map((row) => [row.fid, row]));

console.log('[design-calculator] lookup loaded', {
  rainEvents: rainEventsById.size,
  catchments: catchmentsByFid.size,
});

function runoffVolume(coefficient, areaM2, rainfallMm) {
  return Math.round((coefficient * areaM2 * rainfallMm) / 1000 * 100) / 100;
}

// ── GET /api/design-calculator/runoff?fid=&event= ───────────────────────────
calculatorRouter.get('/runoff', getRunoff);

function getRunoff(req, res) {
  const fid = Number(req.query.fid);
  const eventId = String(req.query.event || '');
  const event = rainEventsById.get(eventId);
  const catchment = Number.isInteger(fid) ? catchmentsByFid.get(fid) : null;

  console.log('[design-calculator] runoff request', {
    fid: req.query.fid,
    parsedFid: fid,
    event: eventId,
    eventFound: Boolean(event),
    catchmentFound: Boolean(catchment),
  });

  if (!event || !catchment) {
    console.log('[design-calculator] runoff rejected', {
      reason: !event ? 'unknown rain event' : 'unknown subcatchment',
    });
    return res.status(400).json({ message: 'Choose a subcatchment and a rain event.' });
  }

  const runoffM3 = runoffVolume(catchment.runoffCoefficient, catchment.drainageAreaM2, event.rainfallMm);
  console.log('[design-calculator] runoff result', {
    fid,
    event: event.id,
    runoffCoefficient: catchment.runoffCoefficient,
    drainageAreaM2: catchment.drainageAreaM2,
    rainfallMm: event.rainfallMm,
    runoffM3,
  });

  res.json({
    fid,
    event: event.id,
    label: event.label,
    runoffM3,
  });
}


// ════════════════════════════════════════════════════════════════════════════
// 3. START
// Only when run directly (node server.js). Tests load the app without this.
// ════════════════════════════════════════════════════════════════════════════


if (require.main === module) {
  connectDB().then((conn) => {
    if (conn) {
      migratePendingUsers();
      logLayerCounts();
    }
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`📡 Server running on http://localhost:${PORT}`);
  });
}

module.exports = app;
