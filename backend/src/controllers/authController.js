import jwt from 'jsonwebtoken';
import User from '../models/User.js';

function generateToken(user) {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    throw new Error('JWT_SECRET is not defined in environment variables.');
  }

  return jwt.sign(
    { id: user._id, role: user.role, tokenVersion: user.tokenVersion ?? 0 },
    jwtSecret,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

function formatSafeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    hospitalId: user.hospitalId || null,
    doctorId: user.doctorId || null,
    isActive: user.isActive,
    age: user.age,
    gender: user.gender,
    bloodGroup: user.bloodGroup,
    city: user.city,
    createdAt: user.createdAt,
  };
}

export async function registerUser(req, res, next) {
  try {
    const { name, email, phone, password, role = 'patient', city } = req.body;

    if (!name || !email || !password) {
      res.status(400);
      throw new Error('Name, email, and password are required.');
    }

    if (typeof password !== 'string' || password.length < 6) {
      res.status(400);
      throw new Error('Password must be at least 6 characters long.');
    }

    const normalizedRole = String(role).toLowerCase().trim();
    if (normalizedRole !== 'patient') {
      res.status(403);
      throw new Error('Only patient accounts can be self-registered.');
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
      res.status(409);
      throw new Error('An account with this email already exists.');
    }

    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      phone: phone ? String(phone).trim() : '',
      password,
      role: normalizedRole,
      city: city ? String(city).trim() : undefined,
    });

    const token = generateToken(user);

    res.status(201).json({
      success: true,
      message: 'Account registered successfully.',
      token,
      user: formatSafeUser(user),
    });
  } catch (error) {
    next(error);
  }
}

export async function loginUser(req, res, next) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400);
      throw new Error('Email and password are required.');
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail }).select('+password');

    if (!user || !(await user.matchPassword(password))) {
      res.status(401);
      throw new Error('Invalid email or password.');
    }

    if (!user.isActive) {
      res.status(403);
      throw new Error('This account has been deactivated.');
    }

    const token = generateToken(user);

    res.status(200).json({
      success: true,
      message: 'Login successful.',
      token,
      user: formatSafeUser(user),
    });
  } catch (error) {
    next(error);
  }
}

export async function getMe(req, res) {
  res.status(200).json({
    success: true,
    user: formatSafeUser(req.user),
  });
}

export async function updatePatientProfile(req, res, next) {
  try {
    const allowedFields = new Set([
      'name',
      'phone',
      'age',
      'gender',
      'bloodGroup',
      'city',
    ]);
    const submittedFields = Object.keys(req.body || {});
    const unsupportedFields = submittedFields.filter(
      (field) => !allowedFields.has(field)
    );

    if (unsupportedFields.length > 0) {
      res.status(400);
      throw new Error('Profile updates may only change basic patient details.');
    }

    if (submittedFields.length === 0) {
      res.status(400);
      throw new Error('Provide at least one profile field to update.');
    }

    if (req.body.name !== undefined) {
      if (typeof req.body.name !== 'string' || !req.body.name.trim()) {
        res.status(400);
        throw new Error('Name must be a non-empty string.');
      }
      if (req.body.name.trim().length > 120) {
        res.status(400);
        throw new Error('Name must be 120 characters or fewer.');
      }
      req.user.name = req.body.name.trim();
    }

    for (const field of ['phone', 'city', 'bloodGroup']) {
      if (req.body[field] === undefined) continue;
      if (typeof req.body[field] !== 'string') {
        res.status(400);
        throw new Error(`${field} must be a string.`);
      }
      const value = req.body[field].trim();
      const maxLength = field === 'city' ? 100 : field === 'phone' ? 32 : 10;
      if (value.length > maxLength) {
        res.status(400);
        throw new Error(`${field} must be ${maxLength} characters or fewer.`);
      }
      req.user[field] = value || undefined;
    }

    if (req.body.age !== undefined) {
      if (req.body.age === null || req.body.age === '') {
        req.user.age = undefined;
      } else {
        const ageInput = req.body.age;
        const age =
          typeof ageInput === 'number'
            ? ageInput
            : typeof ageInput === 'string' && /^\d+$/.test(ageInput.trim())
              ? Number(ageInput)
              : NaN;
        if (!Number.isInteger(age) || age < 0 || age > 130) {
          res.status(400);
          throw new Error('Age must be a whole number between 0 and 130.');
        }
        req.user.age = age;
      }
    }

    if (req.body.gender !== undefined) {
      if (req.body.gender === null || req.body.gender === '') {
        req.user.gender = undefined;
      } else if (!['Male', 'Female', 'Other'].includes(req.body.gender)) {
        res.status(400);
        throw new Error('Gender must be Male, Female, or Other.');
      } else {
        req.user.gender = req.body.gender;
      }
    }

    await req.user.save();
    res.status(200).json({
      success: true,
      message: 'Patient profile updated successfully.',
      user: formatSafeUser(req.user),
    });
  } catch (error) {
    next(error);
  }
}

export async function logoutUser(req, res, next) {
  try {
    const result = await User.updateOne(
      { _id: req.user._id },
      { $inc: { tokenVersion: 1 } }
    );
    if (result.matchedCount === 0) {
      res.status(401);
      throw new Error('Not authorized. User account not found.');
    }

    res.status(200).json({
      success: true,
      message: 'Logged out successfully.',
    });
  } catch (error) {
    next(error);
  }
}
