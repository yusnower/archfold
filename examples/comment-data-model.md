# 评论系统多模数据建模

PostgreSQL 保存评论与回复的稳定关系，Redis ZSET 维护评论热度，MongoDB 保存带嵌套快照的审计文档。公共时间字段通过普通对象展开；每张卡获得独立字段锚点。

回复的 `parentReplyId` 使用延迟箭头引用同卡 `id`，形成可空自引用。缓存成员和审计文档直接引用评论主键，明确跨存储逻辑关联；引用字段不会自动继承主键约束。

```jsd
const table = card.preset({ kind: "PG · TABLE", tone: "indigo" })
const redis = card.preset({ kind: "REDIS", tone: "rose" })
const mongo = card.preset({ kind: "MONGO · JSON", tone: "emerald" })

const timestamps = {
  createdAt: field("timestamptz"),
  updatedAt: field("timestamptz", { optional: true }),
}

comment = table({
  name: "顶层评论",
  fields: {
    id: field("uuid", { key: true, badge: "PK" }),
    targetType: field("text", { desc: "评论对象类型" }),
    targetId: field("uuid", { desc: "评论对象 ID" }),
    authorId: field("uuid"),
    content: field("text"),
    status: field("text", { default: "visible" }),
    likeCount: field("int", { default: 0 }),
    ...timestamps,
  },
})

reply = table({
  name: "评论回复",
  fields: {
    id: field("uuid", { key: true, badge: "PK" }),
    commentId: field(comment.id, { badge: "FK" }),
    parentReplyId: field(() => reply.id, { optional: true, badge: "FK" }),
    authorId: field("uuid"),
    content: field("text"),
    status: field("text", { default: "visible" }),
    ...timestamps,
  },
})

hotCache = redis({
  name: "comment:hot:{targetId}",
  badges: ["ZSET", "TTL 10m"],
  fields: {
    member: field(comment.id, { badge: "REF" }),
    score: field("float64", { desc: "热度权重" }),
    ...timestamps,
  },
})

auditDoc = mongo({
  name: "comment_audit",
  fields: {
    _id: field("ObjectId", { key: true, badge: "PK" }),
    commentId: field(comment.id, { badge: "REF" }),
    snapshot: {
      beforeText: field("string"),
      clientIp: field("string"),
      riskTags: field("string[]"),
      author: {
        id: field("uuid"),
        displayName: field("string"),
      },
    },
    ...timestamps,
  },
})
```

`footer` 可补充唯一索引或一致性约束。若真实字段名为 `to`、`call`、`self` 或 `$`，声明仍可照常书写，外部锚点改用 `comment.$("to")` 这样的形式。
