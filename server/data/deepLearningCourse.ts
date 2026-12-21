// Deep Learning & Computer Vision: the wording, fee and category set by MounTech in December 2026.
export const DEEP_LEARNING_ID = "deep-learning-computer-vision";

export const DEEP_LEARNING_OLD = {
  topic: "Agentic AI & Systems",
  priceLabel: "NPR 10,000 / USD 100",
  price: 100,
  icon: "agents",
  description: "Neural networks from scratch",
  fullDescription: "Mathematical foundations followed by PyTorch implementation. Final project is a production computer vision model on Nepal-domain imagery.",
};

export const DEEP_LEARNING_NEW = {
  topic: "Deep Learning",
  priceLabel: "NPR 8,000 / USD 80",
  price: 80,
  icon: "dl",
  description:
    "Build neural networks from the maths up in PyTorch, then apply them to detection, segmentation and OCR, finishing with a flood detection model on Nepal satellite imagery.",
  fullDescription: [
    "Learn how neural networks work, then build them yourself in PyTorch.",
    "The course starts with the mathematics behind neural networks. It then moves on to computer vision: object detection with the YOLO family, semantic and instance segmentation, and a Devanagari OCR pipeline.",
    "You finish with a capstone project. You train a flood detection model on Nepal flood imagery from Sentinel-1 satellite data, deploy it as an inference API, and connect it to an alert pipeline.",
    "The course runs for 10 weeks, with 4 hours of classes each week on Saturdays and Sundays, 40 hours in total. Classes are recorded. Your instructor is Dr. Sarbagya R. Shakya.",
  ].join("\n\n"),
};
