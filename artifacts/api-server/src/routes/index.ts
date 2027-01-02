import voiceRouter from "./voice";
import displayPlanRouter from "./display-plan";
import rewardsRouter from "./rewards";
import quranRouter from "./quran";
import homeworkInbox from "./homework-inbox";
import { Router, type IRouter } from "express";
import announcementRouter from "./announcement";
import healthRouter from "./health";
import authRouter from "./auth";
import householdRouter from "./household";
import schoolworkRouter from "./schoolwork";
import calendarRouter from "./calendar";
import { householdScope } from "../middlewares/household";
import pluginsRouter from "./plugins";
import googleRouter from "./google";
import classroomRouter from "./classroom";
import feedsRouter from "./feeds";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(voiceRouter);
router.use(householdScope);
router.use(displayPlanRouter);
router.use("/integrations/homework-inbox", homeworkInbox);
router.use(announcementRouter);
router.use("/quran", quranRouter);
router.use("/rewards", rewardsRouter);
router.use(pluginsRouter);
router.use(googleRouter);
router.use(classroomRouter);
router.use(householdRouter);
router.use(schoolworkRouter);
router.use(calendarRouter);
router.use(feedsRouter);

export default router;
