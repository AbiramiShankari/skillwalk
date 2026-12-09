const { v4: uuidv4 } = require('uuid');
const { pool, withTransaction } = require('../../src/config/database');

const CATEGORIES = [
  { name: 'Web Development', slug: 'web-development', description: 'Full-stack, frontend, and backend web engineering programmes', sort_order: 2 },
  { name: 'AI & Software Engineering', slug: 'ai-software-engineering', description: 'Production AI, APIs, and full-stack engineering programmes', sort_order: 1 },
  { name: 'Cybersecurity', slug: 'cybersecurity', description: 'Network security, ethical hacking, and defensive security programmes', sort_order: 3 },
  { name: 'Data Science', slug: 'data-science', description: 'Data analytics, machine learning, and predictive modelling programmes', sort_order: 4 },
];

const PROGRAMMES = [
  {
    name: 'MEAN Stack Development',
    slug: 'mean-stack-development',
    offering_type: 'course',
    category_slug: 'web-development',
    level: 'intermediate',
    target_audience: 'all',
    duration_label: '8 Months',
    duration_hours: 320,
    short_description: 'Learn to design and develop end-to-end web applications using Angular, Node.js, Express.js and MongoDB.',
    full_description: 'Learn to design and develop end-to-end web applications using Angular, Node.js, Express.js and MongoDB. Designed for students, graduates and aspiring full-stack developers, culminating in an Employee Management System capstone with role-based access.',
    prerequisites: ['Basic computer knowledge', 'JavaScript familiarity is helpful'],
    eligibility: 'Students, graduates and aspiring full-stack developers.',
    learning_outcomes: ['Angular development', 'REST APIs', 'MongoDB', 'Authentication and authorization', 'Production deployment'],
    capstone: 'Employee management system with role-based access.',
    modules: ['Web Fundamentals', 'JavaScript and TypeScript', 'Angular', 'Node.js and Express', 'MongoDB', 'API Integration', 'Security and Testing', 'Deployment'],
  },
  {
    name: 'MERN Stack Development',
    slug: 'mern-stack-development',
    offering_type: 'course',
    category_slug: 'web-development',
    level: 'intermediate',
    target_audience: 'all',
    duration_label: '8 Months',
    duration_hours: 320,
    short_description: 'Learn modern full-stack JavaScript development using React, Node.js, Express.js and MongoDB.',
    full_description: 'Learn modern full-stack JavaScript development using React, Node.js, Express.js and MongoDB. Ideal for students, aspiring web developers and frontend developers, with an E-commerce or Job Portal capstone featuring user and admin dashboards.',
    prerequisites: ['Basic computer knowledge', 'Programming familiarity'],
    eligibility: 'Students, aspiring web developers and frontend developers.',
    learning_outcomes: ['React interfaces', 'REST APIs', 'MongoDB integration', 'Authentication', 'Production deployment'],
    capstone: 'E-commerce or job portal with user and admin dashboards.',
    modules: ['Web Fundamentals', 'JavaScript', 'React', 'Node.js and Express', 'MongoDB', 'Authentication', 'Testing', 'Deployment'],
  },
  {
    name: 'Full Stack Development with AI',
    slug: 'full-stack-development-with-ai',
    offering_type: 'course',
    category_slug: 'ai-software-engineering',
    level: 'intermediate',
    target_audience: 'all',
    duration_label: '9 Months',
    duration_hours: 360,
    short_description: 'Combine modern frontend and backend development with AI integrations to build intelligent web applications.',
    full_description: 'Combine modern frontend and backend development with AI integrations to build intelligent web applications. Built for developers, students and aspiring AI application engineers, culminating in an AI-powered document assistant with file upload, semantic search and question answering.',
    prerequisites: ['Basic programming knowledge', 'Python or JavaScript familiarity recommended'],
    eligibility: 'Developers, students and aspiring AI application engineers.',
    learning_outcomes: ['Full-stack applications', 'LLM API integration', 'AI assistants', 'Embeddings and retrieval-based AI features'],
    capstone: 'AI-powered document assistant with file upload, semantic search and question answering.',
    modules: ['Web Fundamentals', 'React', 'Backend and APIs', 'SQL', 'Python for AI', 'LLM APIs', 'Embeddings and RAG', 'AI Application Deployment'],
  },
  {
    name: 'Java Full Stack Development',
    slug: 'java-full-stack-development',
    offering_type: 'course',
    category_slug: 'web-development',
    level: 'intermediate',
    target_audience: 'all',
    duration_label: '8 Months',
    duration_hours: 320,
    short_description: 'Develop enterprise-style applications using Java, Spring Boot, relational databases and modern frontend technologies.',
    full_description: 'Develop enterprise-style applications using Java, Spring Boot, relational databases and modern frontend technologies. Tailored for computer science students, graduates and aspiring Java developers, with an HR management or banking application capstone.',
    prerequisites: ['Basic programming knowledge'],
    eligibility: 'Computer science students, graduates and aspiring Java developers.',
    learning_outcomes: ['Object-Oriented Programming', 'Spring Boot REST APIs', 'SQL and JPA', 'Application security', 'Testing and deployment'],
    capstone: 'HR management or banking application with authentication and role-based access.',
    modules: ['Core Java', 'Advanced Java', 'SQL and JDBC', 'HTML, CSS and JavaScript', 'Spring Boot', 'JPA and Hibernate', 'Spring Security', 'Testing and Deployment'],
  },
  {
    name: 'Python Full Stack Development',
    slug: 'python-full-stack-development',
    offering_type: 'course',
    category_slug: 'web-development',
    level: 'beginner',
    target_audience: 'all',
    duration_label: '7 Months',
    duration_hours: 280,
    short_description: 'Learn Python-based application development from frontend interfaces to backend APIs and database integration.',
    full_description: 'Learn Python-based application development from frontend interfaces to backend APIs and database integration. Designed for beginners, students and aspiring Python developers, culminating in an Online Learning Management System capstone.',
    prerequisites: ['Basic computer knowledge'],
    eligibility: 'Beginners, students and aspiring Python developers.',
    learning_outcomes: ['Python programming', 'Django and FastAPI', 'REST APIs', 'SQL databases', 'Deployment'],
    capstone: 'Online learning management system with student and instructor dashboards.',
    modules: ['Python', 'HTML, CSS and JavaScript', 'Django', 'FastAPI', 'SQL', 'Authentication', 'Testing', 'Deployment'],
  },
  {
    name: 'Cybersecurity & Ethical Hacking',
    slug: 'cybersecurity-ethical-hacking',
    offering_type: 'course',
    category_slug: 'cybersecurity',
    level: 'beginner',
    target_audience: 'all',
    duration_label: '6 Months',
    duration_hours: 240,
    short_description: 'Learn cybersecurity fundamentals, vulnerability assessment and authorized penetration-testing techniques.',
    full_description: 'Learn cybersecurity fundamentals, vulnerability assessment and authorized penetration-testing techniques. All practical testing is restricted to authorized labs and systems. Built for students, IT professionals and aspiring cybersecurity analysts.',
    prerequisites: ['Basic computer and networking knowledge recommended'],
    eligibility: 'Students, IT professionals and aspiring cybersecurity analysts.',
    learning_outcomes: ['Network security', 'Vulnerability identification', 'Controlled security assessment', 'Professional security reporting'],
    capstone: 'Authorized security assessment of a deliberately vulnerable lab application, including remediation recommendations.',
    modules: ['Networking', 'Linux', 'Security Fundamentals', 'Cryptography', 'OWASP', 'Vulnerability Assessment', 'Authorized Penetration Testing', 'Incident Response'],
  },
  {
    name: 'Data Analytics',
    slug: 'data-analytics',
    offering_type: 'course',
    category_slug: 'data-science',
    level: 'beginner',
    target_audience: 'all',
    duration_label: '5 Months',
    duration_hours: 200,
    short_description: 'Develop skills to clean, analyse and visualize data to support business decisions.',
    full_description: 'Develop skills to clean, analyse and visualize data to support business decisions. Ideal for students, graduates, business professionals and aspiring data analysts, culminating in a Business Performance Dashboard capstone.',
    prerequisites: ['Basic computer knowledge'],
    eligibility: 'Students, graduates, business professionals and aspiring data analysts.',
    learning_outcomes: ['Excel', 'SQL', 'Python data analysis', 'Data preparation', 'Power BI dashboards', 'Insight communication'],
    capstone: 'Business performance dashboard covering sales, revenue, customer trends and regional performance.',
    modules: ['Excel', 'SQL', 'Python', 'Pandas and NumPy', 'Data Cleaning', 'Statistics', 'Power BI', 'Dashboard Storytelling'],
  },
  {
    name: 'Data Science & Machine Learning',
    slug: 'data-science-machine-learning',
    offering_type: 'course',
    category_slug: 'data-science',
    level: 'intermediate',
    target_audience: 'all',
    duration_label: '8 Months',
    duration_hours: 320,
    short_description: 'Learn Python, statistics and machine learning techniques to explore data and build predictive models.',
    full_description: 'Learn Python, statistics and machine learning techniques to explore data and build predictive models. Designed for students, graduates and aspiring data scientists or machine learning engineers, culminating in a customer churn or predictive sales modelling capstone.',
    prerequisites: ['Python basics', 'Foundational mathematics recommended'],
    eligibility: 'Students, graduates and aspiring data scientists or machine learning engineers.',
    learning_outcomes: ['Exploratory data analysis', 'Feature engineering', 'Supervised and unsupervised learning', 'Model evaluation', 'Model deployment'],
    capstone: 'Customer churn prediction or predictive sales modelling application.',
    modules: ['Python', 'Mathematics and Statistics', 'Data Preparation', 'EDA', 'Feature Engineering', 'Supervised ML', 'Unsupervised ML', 'Evaluation', 'Deployment'],
  },
];

async function seedProgrammes() {
  const results = [];
  await withTransaction(async (conn) => {
    const [admins] = await conn.execute('SELECT id FROM admin_users WHERE deleted_at IS NULL LIMIT 1');
    const adminId = admins[0] ? admins[0].id : null;

    const catMap = {};
    for (const cat of CATEGORIES) {
      const [existingCat] = await conn.execute(
        'SELECT id FROM course_categories WHERE slug = ? AND deleted_at IS NULL',
        [cat.slug]
      );
      if (existingCat.length > 0) {
        catMap[cat.slug] = existingCat[0].id;
      } else {
        const catId = uuidv4();
        await conn.execute(
          'INSERT INTO course_categories (id, name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, ?, 1)',
          [catId, cat.name, cat.slug, cat.description, cat.sort_order]
        );
        catMap[cat.slug] = catId;
      }
    }

    for (const prog of PROGRAMMES) {
      const [existingCourse] = await conn.execute(
        'SELECT id FROM courses WHERE slug = ? AND deleted_at IS NULL',
        [prog.slug]
      );

      let courseId;
      let created = false;
      if (existingCourse.length > 0) {
        courseId = existingCourse[0].id;
      } else {
        courseId = uuidv4();
        created = true;
        await conn.execute(
          `INSERT INTO courses (
            id, category_id, offering_type, name, slug, short_description, full_description,
            target_audience, level, duration_label, duration_hours, learning_mode, language,
            learning_outcomes, prerequisites, eligibility,
            certificate_available, is_featured, status, seo_title, seo_description,
            standard_price, discount_amount, discount_percentage, registration_fee,
            installment_options, currency, tax_rate, published_at, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'hybrid', 'English', ?, ?, ?, 1, 0, 'published', ?, ?, 0, 0, 0, 0, '[]', 'INR', 0, NOW(3), ?)`,
          [
            courseId,
            catMap[prog.category_slug],
            prog.offering_type,
            prog.name,
            prog.slug,
            prog.short_description,
            prog.full_description,
            prog.target_audience,
            prog.level,
            prog.duration_label,
            prog.duration_hours,
            JSON.stringify(prog.learning_outcomes),
            JSON.stringify(prog.prerequisites),
            prog.eligibility,
            `${prog.name} | Skillwalk`,
            prog.short_description,
            adminId,
          ]
        );
      }

      const [existingMods] = await conn.execute(
        'SELECT COUNT(*) AS cnt FROM curriculum_modules WHERE course_id = ? AND deleted_at IS NULL',
        [courseId]
      );
      let modulesInserted = 0;
      let lessonsInserted = 0;

      if (Number(existingMods[0].cnt) === 0) {
        for (let i = 0; i < prog.modules.length; i++) {
          const modTitle = prog.modules[i];
          const modId = uuidv4();
          await conn.execute(
            `INSERT INTO curriculum_modules (id, course_id, title, description, sort_order, duration_minutes, learning_outcomes, is_published)
             VALUES (?, ?, ?, ?, ?, 240, '[]', 1)`,
            [modId, courseId, modTitle, `Core concepts and hands-on practice for ${modTitle}`, i + 1]
          );
          modulesInserted++;

          await conn.execute(
            `INSERT INTO curriculum_lessons (id, module_id, chapter_title, title, description, topics, learning_outcomes, duration_minutes, sort_order, is_published)
             VALUES (?, ?, ?, ?, ?, ?, '[]', 120, 1, 1)`,
            [uuidv4(), modId, modTitle, `${modTitle}: Concepts & Architecture`, `Foundational theory and implementation patterns for ${modTitle}.`, JSON.stringify([modTitle, 'Best Practices'])]
          );
          await conn.execute(
            `INSERT INTO curriculum_lessons (id, module_id, chapter_title, title, description, topics, learning_outcomes, duration_minutes, sort_order, is_published)
             VALUES (?, ?, ?, ?, ?, ?, '[]', 120, 2, 1)`,
            [uuidv4(), modId, modTitle, `${modTitle}: Hands-on Lab & Exercise`, `Practical guided exercise applying ${modTitle}.`, JSON.stringify(['Hands-on Lab', 'Code Review'])]
          );
          lessonsInserted += 2;
        }

        const capModId = uuidv4();
        await conn.execute(
          `INSERT INTO curriculum_modules (id, course_id, title, description, sort_order, duration_minutes, learning_outcomes, is_published)
           VALUES (?, ?, 'Capstone Project', ?, ?, 360, '[]', 1)`,
          [capModId, courseId, prog.capstone, prog.modules.length + 1]
        );
        modulesInserted++;

        await conn.execute(
          `INSERT INTO curriculum_lessons (id, module_id, chapter_title, title, description, topics, learning_outcomes, duration_minutes, sort_order, is_published)
           VALUES (?, ?, 'Capstone', ?, ?, ?, '[]', 360, 1, 1)`,
          [uuidv4(), capModId, `Capstone: ${prog.name}`, prog.capstone, JSON.stringify(['Architecture', 'Implementation', 'Review'])]
        );
        lessonsInserted++;
      }

      results.push({
        name: prog.name,
        id: courseId,
        slug: prog.slug,
        category: prog.category_slug,
        offering_type: prog.offering_type,
        created,
        modulesInserted,
        lessonsInserted,
      });
    }
  });

  console.log(JSON.stringify(results, null, 2));
}

seedProgrammes()
  .then(() => pool.end())
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
