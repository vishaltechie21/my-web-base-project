# 📋 RushClick CRM - Project Rules & Best Practices

## 🎯 Code Quality Standards

### TypeScript Guidelines
- **NEVER use `any` type** - Always define proper types and interfaces
- Use strict TypeScript configuration with `strict: true`
- Define interfaces for all data structures and API responses
- Use type guards and proper type checking
- Prefer `unknown` over `any` when type is uncertain
- Use generic types for reusable components and functions

```typescript
// ✅ Good
interface User {
  id: string;
  email: string;
  role: 'administrator' | 'super_admin' | 'sub_admin' | 'user';
  companyId: string;
}

// ❌ Bad
const user: any = { id: 1, email: 'test@test.com' };
```

### Commenting Standards
- **Write meaningful comments** that explain the "why" not the "what"
- Comment complex business logic and algorithms
- Document function parameters and return types using JSDoc
- Explain non-obvious code decisions
- **Avoid unnecessary comments** for self-explanatory code

```typescript
// ✅ Good
/**
 * Assigns a lead to a user in the hierarchy
 * Ensures proper authorization based on user role
 * @param leadId - UUID of the lead to assign
 * @param assigneeId - UUID of the user to assign to
 * @param currentUserId - UUID of the user making the assignment
 * @returns Promise<LeadAssignment> - The assignment record
 */
async function assignLead(
  leadId: string, 
  assigneeId: string, 
  currentUserId: string
): Promise<LeadAssignment> {
  // Check if current user has permission to assign to this user
  // based on hierarchical relationship
  await validateAssignmentPermission(currentUserId, assigneeId);
  
  return await createAssignment(leadId, assigneeId, currentUserId);
}

// ❌ Bad
// This function assigns a lead
function assignLead(leadId: string, assigneeId: string) {
  // Assign lead to user
  return assignLeadToUser(leadId, assigneeId);
}
```

## 🏗️ Architecture & Structure

### Folder Structure
```
src/
├── components/           # Reusable UI components
│   ├── ui/              # Basic UI components (buttons, inputs, etc.)
│   ├── forms/           # Form-specific components
│   ├── layout/          # Layout components (header, sidebar, etc.)
│   └── features/        # Feature-specific components
├── pages/               # Page components (route-level)
├── hooks/               # Custom React hooks
├── services/            # API services and external integrations
├── store/               # State management (Zustand/Redux)
├── types/               # TypeScript type definitions
├── utils/               # Utility functions
├── constants/           # Application constants
├── styles/              # Global styles and Tailwind config
└── __tests__/           # Test files
```

### Component Naming
- Use PascalCase for component files: `UserCard.tsx`
- Use camelCase for utility files: `formatDate.ts`
- Use kebab-case for CSS classes: `user-card-container`
- Prefix custom hooks with `use`: `useLeadAssignment.ts`

### File Organization
- One component per file
- Export components as default exports
- Use named exports for utilities and types
- Group related files in folders

## ⚛️ React Best Practices

### Component Structure
```typescript
// ✅ Good component structure
import React from 'react';
import { Button } from '@/components/ui/button';
import { User } from '@/types/user';

interface UserCardProps {
  user: User;
  onEdit: (userId: string) => void;
  onDelete: (userId: string) => void;
}

export default function UserCard({ user, onEdit, onDelete }: UserCardProps) {
  const handleEdit = () => {
    onEdit(user.id);
  };

  const handleDelete = () => {
    onDelete(user.id);
  };

  return (
    <div className="p-4 border rounded-lg">
      <h3 className="font-semibold">{user.firstName} {user.lastName}</h3>
      <p className="text-gray-600">{user.email}</p>
      <div className="mt-4 flex gap-2">
        <Button onClick={handleEdit} variant="outline">
          Edit
        </Button>
        <Button onClick={handleDelete} variant="destructive">
          Delete
        </Button>
      </div>
    </div>
  );
}
```

### Hooks Usage
- Use custom hooks for complex logic
- Extract reusable logic into custom hooks
- Use proper dependency arrays in useEffect
- Handle loading and error states consistently

```typescript
// ✅ Good custom hook
export function useLeadAssignment(leadId: string) {
  const [assignment, setAssignment] = useState<LeadAssignment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchAssignment = async () => {
      try {
        setLoading(true);
        const data = await getLeadAssignment(leadId);
        setAssignment(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch assignment');
      } finally {
        setLoading(false);
      }
    };

    fetchAssignment();
  }, [leadId]);

  return { assignment, loading, error };
}
```

## 🎨 Styling Guidelines

### Tailwind CSS
- Use Tailwind utility classes for styling
- Create custom components with ShadCN UI
- Use CSS variables for theme colors
- Follow mobile-first responsive design
- Use consistent spacing scale

```typescript
// ✅ Good Tailwind usage
<div className="flex flex-col gap-4 p-6 bg-white rounded-lg shadow-md md:flex-row md:gap-6">
  <div className="flex-1">
    <h2 className="text-xl font-semibold text-gray-900">Lead Details</h2>
  </div>
</div>

// ❌ Bad - inline styles
<div style={{ padding: '24px', backgroundColor: 'white' }}>
```

### ShadCN UI Components
- Use ShadCN components as base building blocks
- Customize components through props and variants
- Don't modify ShadCN component source files directly
- Create wrapper components for complex UI patterns

## 🔧 Development Tools

### ESLint Configuration
- Follow the provided ESLint configuration
- Fix all ESLint warnings and errors before committing
- Use ESLint plugins for React, TypeScript, and accessibility
- Configure your IDE to show ESLint errors in real-time

### Prettier
- Use consistent code formatting with Prettier
- Configure your IDE to format on save
- Don't commit code that hasn't been formatted

### Git Workflow
- Use semantic commit messages
- Create feature branches for new functionality
- Write descriptive pull request descriptions
- Keep commits small and focused

```bash
# ✅ Good commit messages
git commit -m "feat: add lead assignment functionality"
git commit -m "fix: resolve user authentication issue"
git commit -m "docs: update API documentation"
git commit -m "refactor: extract user validation logic"

# ❌ Bad commit messages
git commit -m "update code"
git commit -m "fix bug"
git commit -m "changes"
```

## 🧪 Testing Standards

### Test Structure
- Write unit tests for utility functions
- Write integration tests for API calls
- Write component tests for UI components
- Aim for at least 80% code coverage

```typescript
// ✅ Good test structure
describe('useLeadAssignment', () => {
  it('should fetch assignment data successfully', async () => {
    const mockAssignment: LeadAssignment = {
      id: '1',
      leadId: 'lead-1',
      assignedTo: 'user-1',
      assignedBy: 'admin-1',
      assignedAt: new Date(),
      status: 'active'
    };

    jest.spyOn(api, 'getLeadAssignment').mockResolvedValue(mockAssignment);
    
    const { result } = renderHook(() => useLeadAssignment('lead-1'));
    
    await waitFor(() => {
      expect(result.current.assignment).toEqual(mockAssignment);
      expect(result.current.loading).toBe(false);
      expect(result.current.error).toBeNull();
    });
  });
});
```

## 🚀 Performance Guidelines

### Code Splitting
- Use React.lazy() for route-based code splitting
- Implement proper loading states for lazy components
- Optimize bundle size with dynamic imports

### State Management
- Use local state for component-specific data
- Use global state for shared application data
- Avoid prop drilling with context or state management
- Keep state updates predictable and immutable

### API Calls
- Use React Query for server state management
- Implement proper caching strategies
- Handle loading and error states consistently
- Use optimistic updates where appropriate

## 🔒 Security Best Practices

### Input Validation
- Validate all user inputs on both client and server
- Sanitize data before displaying in UI
- Use proper TypeScript types for validation

### Authentication
- Implement proper JWT token handling
- Use secure HTTP-only cookies where appropriate
- Implement proper logout functionality
- Protect routes with authentication guards

## 📝 Documentation

### Code Documentation
- Document complex algorithms and business logic
- Keep README files updated
- Document API endpoints and data structures
- Use JSDoc for function documentation

### Git Documentation
- Write clear commit messages
- Use pull request templates
- Document breaking changes in CHANGELOG
- Keep documentation in sync with code changes

## 🚫 What NOT to Do

- ❌ Don't use `any` type in TypeScript
- ❌ Don't commit console.log statements
- ❌ Don't ignore ESLint warnings
- ❌ Don't use inline styles instead of Tailwind
- ❌ Don't create components without proper TypeScript types
- ❌ Don't commit code without proper formatting
- ❌ Don't use var (use let or const)
- ❌ Don't mutate props or state directly
- ❌ Don't forget error handling
- ❌ Don't write functions without proper return types

## ✅ Code Review Checklist

Before submitting a pull request, ensure:
- [ ] All TypeScript types are properly defined
- [ ] No `any` types are used
- [ ] All ESLint errors are resolved
- [ ] Code is properly formatted with Prettier
- [ ] Meaningful comments are added where needed
- [ ] Tests are written for new functionality
- [ ] Error handling is implemented
- [ ] Loading states are handled
- [ ] Responsive design is implemented
- [ ] Accessibility considerations are met
- [ ] Performance impact is considered
- [ ] Security implications are reviewed

---
