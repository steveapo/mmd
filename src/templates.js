const TEMPLATES = [
  {
    name: 'Basic Flowchart',
    type: 'flowchart TD',
    code: `%% Basic top-down flowchart
%% Use --> for arrows, -.-> for dotted, ==> for thick
%% Node shapes: [rect], (round), {diamond}, ([stadium]), ((circle))
flowchart TD
    Start([Start]) --> Input[/User Input/]
    Input --> Validate{Valid?}
    Validate -->|Yes| Process[Process Data]
    Validate -->|No| Error[Show Error]
    Error --> Input
    Process --> Store[(Database)]
    Store --> Output[/Display Results/]
    Output --> End([End])

    style Start fill:#2ea043,color:#fff
    style End fill:#c83232,color:#fff
    style Error fill:#d29922,color:#fff
`,
  },
  {
    name: 'Horizontal Flow',
    type: 'flowchart LR',
    code: `%% Left-to-right flowchart with subgraphs
%% Subgraphs group related nodes together
flowchart LR
    subgraph Frontend
        A[React App] --> B[API Client]
    end

    subgraph Backend
        C[REST API] --> D[Auth Service]
        C --> E[Business Logic]
        E --> F[(PostgreSQL)]
    end

    subgraph External
        G[Email Service]
        H[Payment Gateway]
    end

    B -->|HTTP/JSON| C
    E --> G
    E --> H
`,
  },
  {
    name: 'Sequence Diagram',
    type: 'sequenceDiagram',
    code: `%% Sequence diagram showing message flow between participants
%% Arrows: ->> solid, -->> dotted, -x cross, -) async
sequenceDiagram
    autonumber
    actor User
    participant Browser
    participant Server
    participant DB as Database

    User->>Browser: Click Login
    Browser->>Server: POST /api/login
    activate Server

    Server->>DB: Query user credentials
    activate DB
    DB-->>Server: User record
    deactivate DB

    alt Valid credentials
        Server-->>Browser: 200 OK + JWT token
        Browser-->>User: Show dashboard
    else Invalid credentials
        Server-->>Browser: 401 Unauthorized
        Browser-->>User: Show error message
    end
    deactivate Server

    Note over Browser,Server: All communication uses HTTPS
`,
  },
  {
    name: 'Class Diagram',
    type: 'classDiagram',
    code: `%% Class diagram with relationships
%% <|-- inheritance, *-- composition, o-- aggregation
%% +public, -private, #protected, ~package
classDiagram
    class Animal {
        <<abstract>>
        +String name
        +int age
        +makeSound()* void
        +move() void
    }

    class Dog {
        +String breed
        +makeSound() void
        +fetch() void
    }

    class Cat {
        +boolean isIndoor
        +makeSound() void
        +purr() void
    }

    class Owner {
        +String name
        +String phone
        +adopt(Animal animal) void
    }

    class Shelter {
        -List~Animal~ animals
        +addAnimal(Animal a) void
        +findByName(String name) Animal
    }

    Animal <|-- Dog
    Animal <|-- Cat
    Owner "1" --> "*" Animal : owns
    Shelter "1" *-- "*" Animal : houses
`,
  },
  {
    name: 'ER Diagram',
    type: 'erDiagram',
    code: `%% Entity Relationship diagram
%% ||--o{ one to many, ||--|| one to one
%% }o--o{ many to many
erDiagram
    CUSTOMER ||--o{ ORDER : places
    CUSTOMER {
        int id PK
        string name
        string email UK
        date created_at
    }

    ORDER ||--|{ ORDER_ITEM : contains
    ORDER {
        int id PK
        int customer_id FK
        date order_date
        string status
        float total
    }

    ORDER_ITEM }o--|| PRODUCT : references
    ORDER_ITEM {
        int id PK
        int order_id FK
        int product_id FK
        int quantity
        float unit_price
    }

    PRODUCT {
        int id PK
        string name
        string description
        float price
        int stock
    }

    PRODUCT }o--|| CATEGORY : belongs_to
    CATEGORY {
        int id PK
        string name
    }
`,
  },
  {
    name: 'Gantt Chart',
    type: 'gantt',
    code: `%% Gantt chart for project planning
%% Tasks can be: done, active, crit (critical), milestone
%% Dependencies: after taskId
gantt
    title Project Launch Timeline
    dateFormat YYYY-MM-DD
    axisFormat %b %d

    section Planning
        Requirements gathering   :done, req, 2025-01-06, 10d
        Technical design         :done, design, after req, 7d
        Architecture review      :milestone, m1, after design, 0d

    section Development
        Backend API              :active, api, after design, 15d
        Frontend UI              :active, ui, after design, 18d
        Database schema          :done, db, after design, 5d
        Integration              :integ, after api, 5d

    section Testing
        Unit tests               :test1, after api, 7d
        Integration tests        :test2, after integ, 5d
        UAT                      :crit, uat, after test2, 5d

    section Launch
        Deployment               :deploy, after uat, 2d
        Go Live                  :milestone, m2, after deploy, 0d
`,
  },
  {
    name: 'State Diagram',
    type: 'stateDiagram-v2',
    code: `%% State diagram for an order lifecycle
%% [*] represents start/end states
%% Use --> for transitions with labels after :
stateDiagram-v2
    [*] --> Draft : Create order

    state Draft {
        [*] --> Editing
        Editing --> Reviewing : Submit
        Reviewing --> Editing : Request changes
    }

    Draft --> Pending : Place order
    Pending --> Processing : Payment received

    state Processing {
        [*] --> Picking
        Picking --> Packing
        Packing --> ReadyToShip
    }

    Processing --> Shipped : Dispatch
    Shipped --> Delivered : Confirm delivery
    Delivered --> [*]

    Pending --> Cancelled : Cancel order
    Processing --> Cancelled : Cancel order
    Cancelled --> [*]

    note right of Shipped
        Tracking number assigned
        Customer notified via email
    end note
`,
  },
  {
    name: 'Pie Chart',
    type: 'pie',
    code: `%% Pie chart showing distribution
%% Format: "Label" : value
pie title Technology Stack Usage
    "JavaScript" : 35
    "Python" : 25
    "TypeScript" : 20
    "Go" : 10
    "Rust" : 5
    "Other" : 5
`,
  },
  {
    name: 'Mindmap',
    type: 'mindmap',
    code: `%% Mindmap diagram
%% Indentation defines hierarchy
%% Shapes: ((cloud)), [square], (rounded), {{hexagon}}
mindmap
    root((Web Development))
        Frontend
            HTML
            CSS
                Flexbox
                Grid
                Animations
            JavaScript
                React
                Vue
                Svelte
        Backend
            Node.js
            Python
            Go
            Databases
                SQL
                NoSQL
        DevOps
            CI/CD
            Docker
            Kubernetes
            Monitoring
        Design
            UI/UX
            Accessibility
            Responsive
`,
  },
  {
    name: 'Git Graph',
    type: 'gitGraph',
    code: `%% Git graph showing branch and merge flow
%% Commands: commit, branch, checkout, merge, cherry-pick
gitGraph
    commit id: "Initial commit"
    commit id: "Add README"

    branch feature/auth
    checkout feature/auth
    commit id: "Add login page"
    commit id: "Add JWT auth"
    commit id: "Add tests"

    checkout main
    commit id: "Update deps"

    branch feature/dashboard
    checkout feature/dashboard
    commit id: "Dashboard layout"
    commit id: "Add charts"

    checkout main
    merge feature/auth id: "Merge auth" tag: "v1.1.0"

    checkout feature/dashboard
    commit id: "Polish UI"

    checkout main
    merge feature/dashboard id: "Merge dashboard" tag: "v1.2.0"
    commit id: "Release prep"
`,
  },
];

let editorModified = false;
let currentEditor = null;

export function initTemplates(editor) {
  currentEditor = editor;
  const templatesMenu = document.getElementById('templates-menu');

  // Build template menu items
  for (const template of TEMPLATES) {
    const btn = document.createElement('button');
    btn.className = 'dropdown-item';
    btn.dataset.templateName = template.name;

    const nameSpan = document.createElement('span');
    nameSpan.textContent = template.name;

    const tagSpan = document.createElement('span');
    tagSpan.className = 'item-tag';
    tagSpan.textContent = template.type;

    btn.appendChild(nameSpan);
    btn.appendChild(tagSpan);
    templatesMenu.appendChild(btn);
  }

  // Track if editor content has been modified from template default
  editor.onDidChangeModelContent(() => {
    editorModified = true;
  });

  // Handle template selection
  templatesMenu.addEventListener('click', (e) => {
    const btn = e.target.closest('.dropdown-item');
    if (!btn) return;

    const templateName = btn.dataset.templateName;
    const template = TEMPLATES.find((t) => t.name === templateName);
    if (!template) return;

    // Close dropdown
    templatesMenu.classList.remove('open');

    if (editorModified) {
      showConfirmDialog(
        `Replace editor content with "${template.name}" template?`,
        () => applyTemplate(template)
      );
    } else {
      applyTemplate(template);
    }
  });
}

function applyTemplate(template) {
  currentEditor.setValue(template.code);
  editorModified = false;
  // Move cursor to start
  currentEditor.setPosition({ lineNumber: 1, column: 1 });
  currentEditor.focus();
}

function showConfirmDialog(message, onConfirm) {
  const overlay = document.createElement('div');
  overlay.className = 'confirm-overlay';

  const dialog = document.createElement('div');
  dialog.className = 'confirm-dialog';

  const msg = document.createElement('p');
  msg.textContent = message;

  const buttons = document.createElement('div');
  buttons.className = 'dialog-buttons';

  const cancelBtn = document.createElement('button');
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', () => overlay.remove());

  const confirmBtn = document.createElement('button');
  confirmBtn.className = 'primary';
  confirmBtn.textContent = 'Replace';
  confirmBtn.addEventListener('click', () => {
    overlay.remove();
    onConfirm();
  });

  buttons.appendChild(cancelBtn);
  buttons.appendChild(confirmBtn);
  dialog.appendChild(msg);
  dialog.appendChild(buttons);
  overlay.appendChild(dialog);
  document.body.appendChild(overlay);

  // Close on overlay click
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });

  // Close on Escape
  const escHandler = (e) => {
    if (e.key === 'Escape') {
      overlay.remove();
      document.removeEventListener('keydown', escHandler);
    }
  };
  document.addEventListener('keydown', escHandler);
}
