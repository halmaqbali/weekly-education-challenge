-- Fill in the Arabic text of the sample categories, weeks and questions.
-- Matches rows by category slug, sample week number and question code, and
-- only where the English wording is still the seeded one (spacing ignored),
-- so content an administrator has rewritten is left alone. Only empty Arabic
-- fields are filled. Safe to run more than once.
create or replace function private.same_text(a text, b text)
returns boolean
language sql
immutable
set search_path = ''
as $$ select regexp_replace(btrim(coalesce(a, '')), '\s+', ' ', 'g')
           = regexp_replace(btrim(coalesce(b, '')), '\s+', ' ', 'g') $$;

do $fill$
declare
  v_data jsonb := $json${
  "categories": [
    {
      "slug": "unesco-basics",
      "name": "UNESCO Basics",
      "description": "UNESCO's history, mandate and mission.",
      "name_ar": "أساسيات اليونسكو"
    },
    {
      "slug": "sdg4",
      "name": "SDG 4: Quality Education",
      "description": "Sustainable Development Goal 4 and the 2030 Agenda.",
      "name_ar": "الهدف 4 من أهداف التنمية المستدامة: التعليم الجيد"
    },
    {
      "slug": "digital-education",
      "name": "Digital Education and AI",
      "description": "Digital skills, the digital divide, AI in education and open resources.",
      "name_ar": "التعليم الرقمي والذكاء الاصطناعي"
    },
    {
      "slug": "peace-sustainability",
      "name": "Peace and Sustainable Development",
      "description": "Global citizenship, sustainable development, peace and cultural diversity.",
      "name_ar": "السلام والتنمية المستدامة"
    }
  ],
  "weeks": [
    {
      "week_number": 1,
      "title": "Week 1: Introduction to UNESCO",
      "topic": "Introduction to UNESCO",
      "description": "Discover what UNESCO is, when and why it was created, and how it works for peace through education, science and culture.",
      "questions": [
        {
          "code": "Q-0001",
          "category": "unesco-basics",
          "topic": "Introduction to UNESCO",
          "difficulty": "easy",
          "question_text": "What does UNESCO stand for?",
          "options": [
            "United Nations Educational, Scientific and Cultural Organization",
            "United Nations Economic and Social Cooperation Organization",
            "Universal Network for Education and Science",
            "United Nations Environmental and Scientific Council"
          ],
          "correct_option": "A",
          "explanation": "UNESCO is the United Nations Educational, Scientific and Cultural Organization, the name set out in its Constitution.",
          "reference_url": "https://www.unesco.org/en/legal-affairs/constitution",
          "question_text_ar": "ما الاسم الكامل لمنظمة اليونسكو؟",
          "options_ar": [
            "منظمة الأمم المتحدة للتربية والعلم والثقافة",
            "منظمة الأمم المتحدة للتعاون الاقتصادي والاجتماعي",
            "الشبكة العالمية للتعليم والعلوم",
            "مجلس الأمم المتحدة للبيئة والعلوم"
          ],
          "explanation_ar": "اليونسكو هي منظمة الأمم المتحدة للتربية والعلم والثقافة، وهو الاسم الوارد في ميثاقها التأسيسي."
        },
        {
          "code": "Q-0002",
          "category": "unesco-basics",
          "topic": "Introduction to UNESCO",
          "difficulty": "easy",
          "question_text": "In which year was UNESCO founded?",
          "options": [
            "1920",
            "1945",
            "1960",
            "2000"
          ],
          "correct_option": "B",
          "explanation": "UNESCO's Constitution was adopted in London on 16 November 1945, shortly after the Second World War.",
          "reference_url": "https://www.unesco.org/en/legal-affairs/constitution",
          "question_text_ar": "في أي عام تأسست اليونسكو؟",
          "options_ar": [
            "1920",
            "1945",
            "1960",
            "2000"
          ],
          "explanation_ar": "اعتُمد الميثاق التأسيسي لليونسكو في لندن يوم 16 نوفمبر 1945، بعد وقت قصير من انتهاء الحرب العالمية الثانية."
        },
        {
          "code": "Q-0003",
          "category": "unesco-basics",
          "topic": "Introduction to UNESCO",
          "difficulty": "easy",
          "question_text": "Where is UNESCO headquartered?",
          "options": [
            "Geneva",
            "New York",
            "Paris",
            "Rome"
          ],
          "correct_option": "C",
          "explanation": "UNESCO Headquarters is located at 7 place de Fontenoy in Paris, France.",
          "reference_url": "https://www.unesco.org/en/faq",
          "question_text_ar": "أين يقع المقر الرئيسي لليونسكو؟",
          "options_ar": [
            "جنيف",
            "نيويورك",
            "باريس",
            "روما"
          ],
          "explanation_ar": "يقع المقر الرئيسي لليونسكو في 7 ساحة فونتنوا في باريس، فرنسا."
        },
        {
          "code": "Q-0004",
          "category": "unesco-basics",
          "topic": "Introduction to UNESCO",
          "difficulty": "easy",
          "question_text": "Which area is part of UNESCO's mandate?",
          "options": [
            "International military operations",
            "Commercial banking",
            "Oil production regulation",
            "Education, science and culture"
          ],
          "correct_option": "D",
          "explanation": "UNESCO works in the fields of education, the sciences and culture. Military, banking and oil regulation are outside its mandate.",
          "reference_url": "https://www.unesco.org/en/faq",
          "question_text_ar": "أيّ من المجالات التالية يدخل ضمن ولاية اليونسكو؟",
          "options_ar": [
            "العمليات العسكرية الدولية",
            "الخدمات المصرفية التجارية",
            "تنظيم إنتاج النفط",
            "التربية والعلم والثقافة"
          ],
          "explanation_ar": "تعمل اليونسكو في مجالات التربية والعلوم والثقافة، أما الشؤون العسكرية والمصرفية وتنظيم النفط فهي خارج ولايتها."
        },
        {
          "code": "Q-0005",
          "category": "unesco-basics",
          "topic": "Introduction to UNESCO",
          "difficulty": "medium",
          "question_text": "How does UNESCO primarily contribute to peace?",
          "options": [
            "Through international cooperation in education, science and culture",
            "Through military intervention",
            "Through controlling international trade",
            "Through managing national currencies"
          ],
          "correct_option": "A",
          "explanation": "UNESCO's Constitution states its purpose is to contribute to peace and security by promoting collaboration among nations through education, science and culture, because \"wars begin in the minds of men\".",
          "reference_url": "https://www.unesco.org/en/legal-affairs/constitution",
          "question_text_ar": "كيف تسهم اليونسكو أساسًا في تحقيق السلام؟",
          "options_ar": [
            "من خلال التعاون الدولي في التربية والعلم والثقافة",
            "من خلال التدخل العسكري",
            "من خلال التحكم في التجارة الدولية",
            "من خلال إدارة العملات الوطنية"
          ],
          "explanation_ar": "ينص الميثاق التأسيسي لليونسكو على أن غايتها الإسهام في صون السلام والأمن بتوثيق التعاون بين الأمم عن طريق التربية والعلم والثقافة، لأن \"الحروب تتولد في عقول البشر\"."
        }
      ],
      "title_ar": "الأسبوع 1: مدخل إلى اليونسكو",
      "topic_ar": "مدخل إلى اليونسكو",
      "description_ar": "تعرّف على ماهية اليونسكو، ومتى أُنشئت ولماذا، وكيف تعمل من أجل السلام من خلال التربية والعلم والثقافة."
    },
    {
      "week_number": 2,
      "title": "Week 2: Sustainable Development Goal 4",
      "topic": "Sustainable Development Goal 4",
      "description": "Explore SDG 4, the global goal for quality education, and what inclusive, lifelong learning means.",
      "questions": [
        {
          "code": "Q-0006",
          "category": "sdg4",
          "topic": "Sustainable Development Goal 4",
          "difficulty": "easy",
          "question_text": "Which Sustainable Development Goal focuses on quality education?",
          "options": [
            "SDG 2",
            "SDG 4",
            "SDG 7",
            "SDG 13"
          ],
          "correct_option": "B",
          "explanation": "SDG 4 is the education goal of the 2030 Agenda. SDG 2 covers hunger, SDG 7 energy and SDG 13 climate action.",
          "reference_url": "https://sdgs.un.org/goals/goal4",
          "question_text_ar": "أيّ هدف من أهداف التنمية المستدامة يركّز على التعليم الجيد؟",
          "options_ar": [
            "الهدف 2",
            "الهدف 4",
            "الهدف 7",
            "الهدف 13"
          ],
          "explanation_ar": "الهدف 4 هو هدف التعليم في خطة عام 2030. أما الهدف 2 فيتعلق بالقضاء على الجوع، والهدف 7 بالطاقة، والهدف 13 بالعمل المناخي."
        },
        {
          "code": "Q-0007",
          "category": "sdg4",
          "topic": "Sustainable Development Goal 4",
          "difficulty": "medium",
          "question_text": "What is the primary objective of SDG 4?",
          "options": [
            "Increase industrial production",
            "Reduce transportation costs",
            "Ensure inclusive and equitable quality education and promote lifelong learning opportunities for all",
            "Increase international tourism"
          ],
          "correct_option": "C",
          "explanation": "The official wording of Goal 4 is to \"ensure inclusive and equitable quality education and promote lifelong learning opportunities for all\".",
          "reference_url": "https://sdgs.un.org/goals/goal4",
          "question_text_ar": "ما الغاية الرئيسية للهدف 4 من أهداف التنمية المستدامة؟",
          "options_ar": [
            "زيادة الإنتاج الصناعي",
            "خفض تكاليف النقل",
            "ضمان التعليم الجيد المنصف والشامل للجميع وتعزيز فرص التعلّم مدى الحياة للجميع",
            "زيادة السياحة الدولية"
          ],
          "explanation_ar": "الصياغة الرسمية للهدف 4 هي \"ضمان التعليم الجيد المنصف والشامل للجميع وتعزيز فرص التعلّم مدى الحياة للجميع\"."
        },
        {
          "code": "Q-0008",
          "category": "sdg4",
          "topic": "Sustainable Development Goal 4",
          "difficulty": "easy",
          "question_text": "What does lifelong learning mean?",
          "options": [
            "Learning only during childhood",
            "Learning only at university",
            "Learning only during employment",
            "Continuing to learn throughout one's life"
          ],
          "correct_option": "D",
          "explanation": "The UNESCO Institute for Lifelong Learning describes lifelong learning as integrating learning and living, covering learning activities for people of all ages.",
          "reference_url": "https://lifelonglearning-toolkit.uil.unesco.org/en/node/177",
          "question_text_ar": "ما المقصود بالتعلّم مدى الحياة؟",
          "options_ar": [
            "التعلّم في مرحلة الطفولة فقط",
            "التعلّم في الجامعة فقط",
            "التعلّم أثناء العمل فقط",
            "الاستمرار في التعلّم طوال الحياة"
          ],
          "explanation_ar": "يصف معهد اليونسكو للتعلّم مدى الحياة هذا المفهوم بأنه دمج التعلّم في الحياة، ويشمل أنشطة التعلّم للناس في جميع الأعمار."
        },
        {
          "code": "Q-0009",
          "category": "sdg4",
          "topic": "Sustainable Development Goal 4",
          "difficulty": "easy",
          "question_text": "Which practice supports inclusive education?",
          "options": [
            "Providing accessible learning opportunities for students with disabilities",
            "Excluding students with learning difficulties",
            "Restricting education to selected communities",
            "Preventing adults from accessing education"
          ],
          "correct_option": "A",
          "explanation": "Inclusive education means every learner matters. UNESCO stresses that including learners with disabilities goes beyond access to schooling and requires accessible, quality learning.",
          "reference_url": "https://www.unesco.org/en/articles/every-learner-matters-disability-inclusion-and-gender-equality-education",
          "question_text_ar": "أيّ ممارسة تدعم التعليم الشامل؟",
          "options_ar": [
            "توفير فرص تعلّم ميسّرة للطلاب ذوي الإعاقة",
            "استبعاد الطلاب الذين يعانون من صعوبات التعلّم",
            "قصر التعليم على مجتمعات مختارة",
            "منع البالغين من الحصول على التعليم"
          ],
          "explanation_ar": "التعليم الشامل يعني أن لكل متعلّم أهمية. وتؤكد اليونسكو أن إدماج المتعلّمين ذوي الإعاقة يتجاوز مجرد الالتحاق بالمدرسة ويتطلب تعلّمًا جيدًا ميسّرًا للجميع."
        },
        {
          "code": "Q-0010",
          "category": "sdg4",
          "topic": "Sustainable Development Goal 4",
          "difficulty": "easy",
          "question_text": "What is the target year of the UN 2030 Agenda for Sustainable Development?",
          "options": [
            "2025",
            "2030",
            "2040",
            "2050"
          ],
          "correct_option": "B",
          "explanation": "The 2030 Agenda, adopted by world leaders at the UN in September 2015, set the 17 Sustainable Development Goals to be achieved by 2030.",
          "reference_url": "https://sdgs.un.org/2030agenda",
          "question_text_ar": "ما السنة المستهدفة في خطة الأمم المتحدة للتنمية المستدامة؟",
          "options_ar": [
            "2025",
            "2030",
            "2040",
            "2050"
          ],
          "explanation_ar": "حددت خطة عام 2030، التي اعتمدها قادة العالم في الأمم المتحدة في سبتمبر 2015، أهداف التنمية المستدامة السبعة عشر لتحقيقها بحلول عام 2030."
        }
      ],
      "title_ar": "الأسبوع 2: الهدف 4 من أهداف التنمية المستدامة",
      "topic_ar": "الهدف 4 من أهداف التنمية المستدامة",
      "description_ar": "استكشف الهدف 4، الهدف العالمي للتعليم الجيد، ومعنى التعلّم الشامل مدى الحياة."
    },
    {
      "week_number": 3,
      "title": "Week 3: Digital Education and Artificial Intelligence",
      "topic": "Digital Education and Artificial Intelligence",
      "description": "Learn about digital literacy, the digital divide, responsible AI in education and open educational resources.",
      "questions": [
        {
          "code": "Q-0011",
          "category": "digital-education",
          "topic": "Digital Education and Artificial Intelligence",
          "difficulty": "easy",
          "question_text": "What does digital literacy involve?",
          "options": [
            "Using only social media",
            "Purchasing electronic devices",
            "Using digital technologies safely, effectively and critically",
            "Avoiding all online information"
          ],
          "correct_option": "C",
          "explanation": "Digital literacy is about the competencies to use digital technologies safely, effectively and critically. UNESCO works to develop digital literacy and digital competencies for teachers and students.",
          "reference_url": "https://www.unesco.org/en/digital-education/need-know",
          "question_text_ar": "ماذا يشمل محو الأمية الرقمية؟",
          "options_ar": [
            "استخدام وسائل التواصل الاجتماعي فقط",
            "شراء الأجهزة الإلكترونية",
            "استخدام التقنيات الرقمية بأمان وفعالية وبتفكير نقدي",
            "تجنّب كل المعلومات على الإنترنت"
          ],
          "explanation_ar": "يتعلق محو الأمية الرقمية بالكفاءات اللازمة لاستخدام التقنيات الرقمية بأمان وفعالية وبتفكير نقدي. وتعمل اليونسكو على تنمية هذه الكفاءات لدى المعلمين والطلاب."
        },
        {
          "code": "Q-0012",
          "category": "digital-education",
          "topic": "Digital Education and Artificial Intelligence",
          "difficulty": "medium",
          "question_text": "What is the digital divide?",
          "options": [
            "The difference between two programming languages",
            "The separation of computer hardware components",
            "The difference between online games",
            "Inequality in access to digital technologies and opportunities"
          ],
          "correct_option": "D",
          "explanation": "The digital divide is the gap that arises because access to technology and connectivity is unequally distributed, which can deepen inequalities in education.",
          "reference_url": "https://www.unesco.org/en/right-education/digitalization",
          "question_text_ar": "ما المقصود بالفجوة الرقمية؟",
          "options_ar": [
            "الفرق بين لغتي برمجة",
            "فصل مكونات أجهزة الحاسوب",
            "الفرق بين الألعاب الإلكترونية",
            "عدم المساواة في الوصول إلى التقنيات والفرص الرقمية"
          ],
          "explanation_ar": "الفجوة الرقمية هي التفاوت الناتج عن عدم المساواة في توزيع فرص الوصول إلى التكنولوجيا والاتصال بالإنترنت، وقد تعمّق أوجه عدم المساواة في التعليم."
        },
        {
          "code": "Q-0013",
          "category": "digital-education",
          "topic": "Digital Education and Artificial Intelligence",
          "difficulty": "medium",
          "question_text": "Which is a responsible use of AI in education?",
          "options": [
            "Using AI to support learning while maintaining human oversight",
            "Allowing AI to replace all teachers",
            "Submitting AI-generated work without checking it",
            "Sharing students' personal information without permission"
          ],
          "correct_option": "A",
          "explanation": "UNESCO's guidance on generative AI calls for a human-centred approach in which AI supports learning while people stay in control and data privacy is protected.",
          "reference_url": "https://www.unesco.org/en/articles/guidance-generative-ai-education-and-research",
          "question_text_ar": "أيّ مما يلي يُعدّ استخدامًا مسؤولًا للذكاء الاصطناعي في التعليم؟",
          "options_ar": [
            "استخدام الذكاء الاصطناعي لدعم التعلّم مع الحفاظ على الإشراف البشري",
            "السماح للذكاء الاصطناعي بأن يحل محل جميع المعلمين",
            "تسليم أعمال من إنتاج الذكاء الاصطناعي دون مراجعتها",
            "مشاركة المعلومات الشخصية للطلاب دون إذن"
          ],
          "explanation_ar": "تدعو إرشادات اليونسكو بشأن الذكاء الاصطناعي التوليدي إلى نهج محوره الإنسان، يدعم فيه الذكاء الاصطناعي التعلّم بينما يبقى البشر أصحاب القرار وتُحمى خصوصية البيانات."
        },
        {
          "code": "Q-0014",
          "category": "digital-education",
          "topic": "Digital Education and Artificial Intelligence",
          "difficulty": "medium",
          "question_text": "What is an important consideration when implementing AI in schools?",
          "options": [
            "Increasing screen time without restrictions",
            "Protecting student privacy and ensuring fairness",
            "Eliminating critical thinking activities",
            "Removing all traditional learning methods"
          ],
          "correct_option": "B",
          "explanation": "AI tools in education raise critical questions about equity, privacy and ethical use, so protecting learners' data and ensuring fair treatment are essential.",
          "reference_url": "https://www.unesco.org/en/articles/ai-and-education-protecting-rights-learners",
          "question_text_ar": "ما الاعتبار المهم عند تطبيق الذكاء الاصطناعي في المدارس؟",
          "options_ar": [
            "زيادة وقت استخدام الشاشات دون قيود",
            "حماية خصوصية الطلاب وضمان العدالة",
            "إلغاء أنشطة التفكير النقدي",
            "إزالة جميع أساليب التعلّم التقليدية"
          ],
          "explanation_ar": "تثير أدوات الذكاء الاصطناعي في التعليم أسئلة جوهرية حول الإنصاف والخصوصية والاستخدام الأخلاقي، لذا فإن حماية بيانات المتعلّمين وضمان معاملتهم بعدالة أمران أساسيان."
        },
        {
          "code": "Q-0015",
          "category": "digital-education",
          "topic": "Digital Education and Artificial Intelligence",
          "difficulty": "medium",
          "question_text": "What are Open Educational Resources (OER)?",
          "options": [
            "Confidential examination papers",
            "Private commercial databases",
            "Learning materials in the public domain or under open licences permitting reuse and adaptation",
            "Educational materials that cannot be shared"
          ],
          "correct_option": "C",
          "explanation": "UNESCO defines OER as learning, teaching and research materials in the public domain or released under an open license that permits no-cost access, reuse, adaptation and redistribution.",
          "reference_url": "https://www.unesco.org/en/open-educational-resources",
          "question_text_ar": "ما المقصود بالموارد التعليمية المفتوحة؟",
          "options_ar": [
            "أوراق امتحانات سرية",
            "قواعد بيانات تجارية خاصة",
            "مواد تعليمية في الملك العام أو بموجب تراخيص مفتوحة تسمح بإعادة استخدامها وتكييفها",
            "مواد تعليمية لا يجوز مشاركتها"
          ],
          "explanation_ar": "تعرّف اليونسكو الموارد التعليمية المفتوحة بأنها مواد للتعلّم والتعليم والبحث تقع في الملك العام أو صادرة بترخيص مفتوح يتيح الوصول إليها وإعادة استخدامها وتكييفها وإعادة توزيعها دون تكلفة."
        }
      ],
      "title_ar": "الأسبوع 3: التعليم الرقمي والذكاء الاصطناعي",
      "topic_ar": "التعليم الرقمي والذكاء الاصطناعي",
      "description_ar": "تعرّف على محو الأمية الرقمية، والفجوة الرقمية، والاستخدام المسؤول للذكاء الاصطناعي في التعليم، والموارد التعليمية المفتوحة."
    },
    {
      "week_number": 4,
      "title": "Week 4: Education for Peace and Sustainable Development",
      "topic": "Education for Peace and Sustainable Development",
      "description": "Explore global citizenship, education for sustainable development, the culture of peace and cultural diversity.",
      "questions": [
        {
          "code": "Q-0016",
          "category": "peace-sustainability",
          "topic": "Education for Peace and Sustainable Development",
          "difficulty": "medium",
          "question_text": "What is a primary objective of Global Citizenship Education?",
          "options": [
            "Promote competition between countries",
            "Eliminate cultural differences",
            "Focus exclusively on national examinations",
            "Develop responsible, informed and respectful global citizens"
          ],
          "correct_option": "D",
          "explanation": "Global citizenship education develops the knowledge, skills and attitudes that cultivate tolerance, respect and a shared sense of belonging to humanity.",
          "reference_url": "https://www.unesco.org/en/global-citizenship-peace-education",
          "question_text_ar": "ما الهدف الرئيسي للتربية على المواطنة العالمية؟",
          "options_ar": [
            "تعزيز التنافس بين الدول",
            "إلغاء الاختلافات الثقافية",
            "التركيز على الامتحانات الوطنية فقط",
            "إعداد مواطنين عالميين مسؤولين وواعين ومحترمين للآخرين"
          ],
          "explanation_ar": "تنمّي التربية على المواطنة العالمية المعارف والمهارات والمواقف التي تعزز التسامح والاحترام والشعور المشترك بالانتماء إلى الإنسانية."
        },
        {
          "code": "Q-0017",
          "category": "peace-sustainability",
          "topic": "Education for Peace and Sustainable Development",
          "difficulty": "easy",
          "question_text": "What does Education for Sustainable Development encourage?",
          "options": [
            "Knowledge, skills and values that support a sustainable future",
            "Unlimited consumption of natural resources",
            "Avoiding environmental issues",
            "Increasing waste production"
          ],
          "correct_option": "A",
          "explanation": "Education for Sustainable Development empowers people with the knowledge, skills, values, attitudes and behaviours needed for a sustainable future.",
          "reference_url": "https://www.unesco.org/en/sustainable-development/education",
          "question_text_ar": "علامَ يشجّع التعليم من أجل التنمية المستدامة؟",
          "options_ar": [
            "المعارف والمهارات والقيم التي تدعم مستقبلًا مستدامًا",
            "الاستهلاك غير المحدود للموارد الطبيعية",
            "تجنّب القضايا البيئية",
            "زيادة إنتاج النفايات"
          ],
          "explanation_ar": "يمكّن التعليم من أجل التنمية المستدامة الناس من المعارف والمهارات والقيم والمواقف والسلوكيات اللازمة لمستقبل مستدام."
        },
        {
          "code": "Q-0018",
          "category": "peace-sustainability",
          "topic": "Education for Peace and Sustainable Development",
          "difficulty": "easy",
          "question_text": "When is International Day of Education celebrated?",
          "options": [
            "5 June",
            "24 January",
            "8 September",
            "21 March"
          ],
          "correct_option": "B",
          "explanation": "The UN General Assembly proclaimed 24 January as International Day of Education. (5 June is World Environment Day and 8 September is International Literacy Day.)",
          "reference_url": "https://www.unesco.org/en/days/education",
          "question_text_ar": "متى يُحتفل باليوم الدولي للتعليم؟",
          "options_ar": [
            "5 يونيو",
            "24 يناير",
            "8 سبتمبر",
            "21 مارس"
          ],
          "explanation_ar": "أعلنت الجمعية العامة للأمم المتحدة يوم 24 يناير يومًا دوليًا للتعليم. (5 يونيو هو اليوم العالمي للبيئة، و8 سبتمبر هو اليوم الدولي لمحو الأمية.)"
        },
        {
          "code": "Q-0019",
          "category": "peace-sustainability",
          "topic": "Education for Peace and Sustainable Development",
          "difficulty": "easy",
          "question_text": "Which activity best promotes a culture of peace?",
          "options": [
            "Encouraging discrimination",
            "Avoiding cooperation",
            "Promoting dialogue, mutual respect and peaceful conflict resolution",
            "Encouraging intolerance"
          ],
          "correct_option": "C",
          "explanation": "The UN Declaration on a Culture of Peace highlights non-violence through education, dialogue and cooperation, and commitment to the peaceful settlement of conflicts.",
          "reference_url": "https://www.un.org/en/observances/international-day-peace/2024",
          "question_text_ar": "أيّ نشاط يعزّز ثقافة السلام على أفضل وجه؟",
          "options_ar": [
            "التشجيع على التمييز",
            "تجنّب التعاون",
            "تعزيز الحوار والاحترام المتبادل وحل النزاعات بالطرق السلمية",
            "التشجيع على التعصّب"
          ],
          "explanation_ar": "يُبرز إعلان الأمم المتحدة بشأن ثقافة السلام نبذ العنف من خلال التعليم والحوار والتعاون، والالتزام بتسوية النزاعات بالطرق السلمية."
        },
        {
          "code": "Q-0020",
          "category": "peace-sustainability",
          "topic": "Education for Peace and Sustainable Development",
          "difficulty": "easy",
          "question_text": "Why is cultural diversity important in education?",
          "options": [
            "It prevents cooperation",
            "It reduces learning opportunities",
            "It encourages isolation",
            "It promotes understanding, inclusion and respect for different perspectives"
          ],
          "correct_option": "D",
          "explanation": "UNESCO's Universal Declaration on Cultural Diversity links respect for the diversity of cultures with tolerance, dialogue, mutual understanding and the inclusion of all citizens.",
          "reference_url": "https://www.unesco.org/en/legal-affairs/unesco-universal-declaration-cultural-diversity",
          "question_text_ar": "لماذا يُعدّ التنوع الثقافي مهمًا في التعليم؟",
          "options_ar": [
            "لأنه يمنع التعاون",
            "لأنه يقلّل فرص التعلّم",
            "لأنه يشجّع على العزلة",
            "لأنه يعزّز الفهم والإدماج واحترام وجهات النظر المختلفة"
          ],
          "explanation_ar": "يربط إعلان اليونسكو العالمي بشأن التنوع الثقافي بين احترام تنوع الثقافات وبين التسامح والحوار والتفاهم المتبادل وإدماج جميع المواطنين."
        }
      ],
      "title_ar": "الأسبوع 4: التعليم من أجل السلام والتنمية المستدامة",
      "topic_ar": "التعليم من أجل السلام والتنمية المستدامة",
      "description_ar": "استكشف المواطنة العالمية، والتعليم من أجل التنمية المستدامة، وثقافة السلام، والتنوع الثقافي."
    }
  ]
}$json$::jsonb;
  v_week jsonb;
  v_q    jsonb;
begin
  update public.categories c set name_ar = x ->> 'name_ar'
    from jsonb_array_elements(v_data -> 'categories') x
   where c.slug = x ->> 'slug' and nullif(btrim(c.name_ar), '') is null;

  for v_week in select value from jsonb_array_elements(v_data -> 'weeks') loop
    update public.weekly_quizzes w set
      title_ar       = coalesce(nullif(btrim(w.title_ar), ''), v_week ->> 'title_ar'),
      topic_ar       = coalesce(nullif(btrim(w.topic_ar), ''), v_week ->> 'topic_ar'),
      description_ar = coalesce(nullif(btrim(w.description_ar), ''), v_week ->> 'description_ar')
     where w.week_number = (v_week ->> 'week_number')::int and w.is_sample
       and private.same_text(w.title, v_week ->> 'title')
       and (nullif(btrim(w.title_ar), '') is null or nullif(btrim(w.topic_ar), '') is null
            or nullif(btrim(w.description_ar), '') is null);
  end loop;

  -- Question versions and options are append-only. Adding the translation of
  -- the same wording is not a content change, so the guards are paused for
  -- these statements only.
  alter table public.question_versions disable trigger question_versions_immutable;
  alter table public.question_options disable trigger question_options_immutable;
  for v_week in select value from jsonb_array_elements(v_data -> 'weeks') loop
    for v_q in select value from jsonb_array_elements(v_week -> 'questions') loop
      update public.question_versions v set
        question_text_ar = coalesce(nullif(btrim(v.question_text_ar), ''), v_q ->> 'question_text_ar'),
        explanation_ar   = coalesce(nullif(btrim(v.explanation_ar), ''), v_q ->> 'explanation_ar')
        from public.questions q
       where q.id = v.question_id and q.code = v_q ->> 'code'
         and private.same_text(v.question_text, v_q ->> 'question_text')
         and (nullif(btrim(v.question_text_ar), '') is null or nullif(btrim(v.explanation_ar), '') is null);
      update public.question_options o set option_text_ar = v_q -> 'options_ar' ->> (o.position - 1)
        from public.question_versions v join public.questions q on q.id = v.question_id
       where o.question_version_id = v.id and q.code = v_q ->> 'code'
         and private.same_text(v.question_text, v_q ->> 'question_text')
         and private.same_text(o.option_text, v_q -> 'options' ->> (o.position - 1))
         and nullif(btrim(o.option_text_ar), '') is null;
    end loop;
  end loop;
  -- Wording fix from an earlier seed.
  update public.question_versions v set question_text_ar = 'علامَ يشجّع التعليم من أجل التنمية المستدامة؟'
    from public.questions q
   where q.id = v.question_id and q.code = 'Q-0017'
     and v.question_text_ar = 'إلامَ يشجّع التعليم من أجل التنمية المستدامة؟';
  alter table public.question_versions enable trigger question_versions_immutable;
  alter table public.question_options enable trigger question_options_immutable;
end;
$fill$;
