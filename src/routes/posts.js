const express = require("express");
const Joi = require("joi");
const validate = require("../middleware/validate");
const config = require("../config");
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

const adapter = new PrismaBetterSqlite3({ url: 'file:./dev.db' });
const prisma = new PrismaClient({ adapter });


const idParam = Joi.object({
  id: Joi.number().integer().positive().required(),
});
const listQuery = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number()
    .integer()
    .min(1)
    .max(config.maxPageSize)
    .default(config.defaultPageSize),
  search: Joi.string().allow("").optional(),
  published: Joi.boolean().optional(),
  authorId: Joi.number().integer().positive().optional(),
  tag: Joi.string().allow("").optional(),
});
const createPost = Joi.object({
  title: Joi.string().min(1).max(200).required(),
  content: Joi.string().allow(null, "").optional(),
  published: Joi.boolean().default(false),
  authorId: Joi.number().integer().positive().required(),
  tags: Joi.array().items(Joi.string().min(1).max(50)).default([]),
});
const updatePost = Joi.object({
  title: Joi.string().min(1).max(200).optional(),
  content: Joi.string().allow(null, "").optional(),
  published: Joi.boolean().optional(),
  tags: Joi.array().items(Joi.string().min(1).max(50)).optional(),
}).min(1);
function normalizeTags(tags) {
  if (!tags) return [];
  const unique = new Set(tags.map((t) => t.trim()).filter(Boolean));
  return [...unique];
}

router.get("/", validate({ query: listQuery }), async (req, res, next) => {
  try {
    const { page, limit, search, published, authorId, tag } = req.query;
    const skip = (page - 1) * limit;
    const where = {};
    if (search) {
      where.title = { contains: search };
    }
    if (typeof published === "boolean") where.published = published;
    if (authorId) where.authorId = authorId;
    if (tag) {
      where.tags = { some: { name: tag } };
    }
    const [total, data] = await prisma.$transaction([
      prisma.post.count({ where }),
      prisma.post.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          author: { select: { id: true, email: true, name: true, role: true } },
          tags: true,
        },
      }),
    ]);
    res.json({
      data,
      meta: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit) || 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", validate({ params: idParam }), async (req, res, next) => {
  try {
    const post = await prisma.post.findUnique({
      where: { id: req.params.id },
      include: {
        author: { select: { id: true, email: true, name: true, role: true } },
        tags: true,
      },
    });
    if (!post) {
      const err = new Error("Пост не найден");
      err.status = 404;
      err.code = "POST_NOT_FOUND";
      return next(err);
    }
    res.json({ data: post });
  } catch (err) {
    next(err);
  }
});

router.post("/", validate({ body: createPost }), async (req, res, next) => {
  try {
    const { title, content, published, authorId, tags } = req.body;
    const tagNames = normalizeTags(tags);
    const post = await prisma.post.create({
      data: {
        title,
        content,
        published,
        authorId,
        tags: {
          connectOrCreate: tagNames.map((name) => ({
            where: { name },
            create: { name },
          })),
        },
      },
      include: {
        author: { select: { id: true, email: true, name: true, role: true } },
        tags: true,
      },
    });
    res.status(201).json({ data: post });
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/:id",
  validate({ params: idParam, body: updatePost }),
  async (req, res, next) => {
    try {
      const { title, content, published, tags } = req.body;
      const data = {};
      if (title !== undefined) data.title = title;
      if (content !== undefined) data.content = content;
      if (published !== undefined) data.published = published;
      if (tags !== undefined) {
        const tagNames = normalizeTags(tags);
        data.tags = {
          set: [],
          connectOrCreate: tagNames.map((name) => ({
            where: { name },
            create: { name },
          })),
        };
      }
      const post = await prisma.post.update({
        where: { id: req.params.id },
        data,
        include: {
          author: { select: { id: true, email: true, name: true, role: true } },
          tags: true,
        },
      });
      res.json({ data: post });
    } catch (err) {
      next(err);
    }
  },
);

router.delete("/:id", validate({ params: idParam }), async (req, res, next) => {
  try {
    await prisma.post.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
