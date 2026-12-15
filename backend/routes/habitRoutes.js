import { Router } from 'express';
import {
  createHabit,
  deleteHabit,
  getHabits,
  logHabitSlip,
  toggleHabitCheckin,
} from '../controllers/habitController.js';

const router = Router();

router.get('/', getHabits);
router.post('/', createHabit);
router.patch('/:id/checkin', toggleHabitCheckin);
router.patch('/:id/slip', logHabitSlip);
router.delete('/:id', deleteHabit);

export default router;
