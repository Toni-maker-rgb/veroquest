import { createDB, type VeroquestDB } from '../infrastructure/database/db';
import { ProfileService } from '../application/profile/profile-service';
import { TaskService } from '../application/task/task-service';
import { HabitService } from '../application/habit/habit-service';
import { GoalService } from '../application/goal/goal-service';
import { QuestService } from '../application/quest/quest-service';
import { MediaService } from '../application/media/media-service';
import { CalendarService } from '../application/calendar/calendar-service';
import { PomodoroService } from '../application/pomodoro/pomodoro-service';
import { L } from '../features/ui/labels';
import { registerServiceWorker } from '../infrastructure/pwa/register';

export interface AppContext {
  db: VeroquestDB;
  profileId: string;
  profiles: ProfileService;
  tasks: TaskService;
  habits: HabitService;
  goals: GoalService;
  quests: QuestService;
  media: MediaService;
  calendar: CalendarService;
  pomodoro: PomodoroService;
  nowISO: () => string;
  newId: () => string;
}

let ctx: AppContext | null = null;
let counter = 0;

const nowISO = (): string => new Date().toISOString();
const newId = (): string => 'ui-' + Date.now().toString(36) + '-' + (counter++).toString(36);

export async function bootstrap(): Promise<AppContext> {
  if (ctx) return ctx;
  const db = createDB();
  const profiles = new ProfileService({ db, nowISO, newId });
  const tasks = new TaskService({ db, nowISO, newId });
  const habits = new HabitService({ db, nowISO, newId });
  const goals = new GoalService({ db, nowISO, newId });
  const quests = new QuestService({ db, nowISO, newId });
  const media = new MediaService({ db, nowISO, newId });
  const calendar = new CalendarService({ db, nowISO });
  const pomodoro = new PomodoroService({ db, nowISO, newId });

  let profileId = await profiles.getActiveProfileId();
  if (!profileId || !(await db.profiles.get(profileId))) {
    const usable = (await profiles.list()).filter((p) => !p.archivedAt);
    if (usable.length > 0) {
      profileId = usable[0].id;
      await profiles.switch(profileId);
    } else {
      profileId = (await profiles.create(L.hero)).id;
    }
  }

  ctx = { db, profileId, profiles, tasks, habits, goals, quests, media, calendar, pomodoro, nowISO, newId };
  registerServiceWorker();
  return ctx;
}

export function getContext(): AppContext {
  if (!ctx) throw new Error('App is not bootstrapped');
  return ctx;
}
