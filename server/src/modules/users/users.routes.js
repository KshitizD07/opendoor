import { Router } from 'express';
import { usersController } from './users.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { validate } from '../../middleware/validate.js';
import { updateProfileSchema } from './users.schema.js';

const router = Router();

/**
 * @route   GET /api/v1/users/profile
 * @desc    Fetch authenticated user's profile
 * @access  Authenticated
 */
router.get(
  '/profile',
  authenticate,
  usersController.getProfile.bind(usersController)
);

/**
 * @route   PUT /api/v1/users/profile
 * @desc    Update authenticated user's profile
 * @access  Authenticated
 */
router.put(
  '/profile',
  authenticate,
  validate(updateProfileSchema),
  usersController.updateProfile.bind(usersController)
);

export default router;
