// Records who changed what, once the change has succeeded.
import { NextFunction, Request, Response } from "express";
import db from "../db/database.js";

export function logChange(action: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    // Read before the handler runs: validation may replace req.body
    const subject = req.params.courseId || req.params.id || req.params.enrollmentId || req.params.lessonId || req.params.code || req.body?.email || req.body?.title;
    const send = res.json.bind(res);
    res.json = (body: any) => {
      if (res.statusCode < 400 && req.user) {
        try {
          db.prepare("INSERT INTO change_log (actor, action, subject, at) VALUES (?, ?, ?, ?)").run(
            req.user.email,
            body?.draft === true ? "Saved a syllabus draft" : action,
            subject ? String(subject) : null,
            new Date().toISOString()
          );
        } catch (err: any) {
          console.error("[CHANGE LOG ERR]", err.message);
        }
      }
      return send(body);
    };
    next();
  };
}
