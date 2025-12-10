# Custom File Sample Feature - Complete Plan

## Table of Contents
1. [Feature Overview](#feature-overview)
2. [User Flows](#user-flows)
3. [Technical Architecture](#technical-architecture)
4. [Data Structure](#data-structure)
5. [Storage Mechanism](#storage-mechanism)
6. [UI Components & Pages](#ui-components--pages)
7. [Validation Rules](#validation-rules)
8. [Integration Points](#integration-points)
9. [Error Handling](#error-handling)
10. [Future Enhancements](#future-enhancements)

---

## Feature Overview

The Custom File Sample feature allows users to create personalized Excel sample file formats for lead imports. Instead of using the default sample file with all available columns, users can create custom formats with only the columns they need, making the import process more streamlined and user-friendly.

### Key Benefits
- **Flexibility**: Users can select only the columns they need
- **Reusability**: Save and reuse custom formats multiple times
- **Consistency**: Standardize import formats across teams
- **Efficiency**: Reduce file size and complexity

---

## User Flows

### Flow 1: Create Custom Sample File Format

```
1. User navigates to Import Leads page (/leads/import)
2. User clicks "Create Your Own Same File Format" button
3. User is redirected to Create Sample File Format page (/leads/import/create-sample)
4. User enters a custom name for the format (1-30 characters)
5. User selects columns by clicking on available column buttons
   - Required columns (First Name, Mobile) are pre-selected and cannot be removed
   - User can toggle optional columns on/off
6. User views preview table showing selected columns
7. User can remove optional columns from preview table (hover to see X button)
8. User clicks "Create Sample File Format" button
9. System validates:
   - Format name is not empty
   - Format name is unique (case-insensitive)
   - At least one column is selected
10. On success:
    - Format is saved to localStorage
    - Success message displayed
    - User redirected to Import Leads page
    - New custom format appears in "Your Custom Sample Files" section
```

### Flow 2: Download Custom Sample File

```
1. User is on Import Leads page (/leads/import)
2. User views "Your Custom Sample Files" section
3. User clicks "Download" button on a custom format card
4. System generates Excel file (.xlsx) with:
   - Headers matching the selected columns
   - Single row with empty cells
   - Filename: {format_name}_sample.xlsx (sanitized)
5. File automatically downloads to user's device
```

### Flow 3: Delete Custom Sample File

```
1. User is on Import Leads page (/leads/import)
2. User views "Your Custom Sample Files" section
3. User clicks trash icon on a custom format card
4. Confirmation modal appears: "Are you sure you want to delete '{format_name}'?"
5. If confirmed:
   - Format is removed from localStorage
   - Success message displayed
   - Format card disappears from UI
6. If cancelled:
   - No action taken
```

### Flow 4: Use Custom Sample File for Import

```
1. User downloads custom sample file
2. User fills in the sample file with lead data
3. User uploads the filled file through Import Leads page
4. System validates file format matches expected columns
5. Leads are imported using the custom format structure
```

---

## Technical Architecture

### Component Structure

```
Client/src/pages/admin/
├── CreateSampleFilePage.tsx    # Main creation page
└── ImportLeadsPage.tsx          # Integration & management page
```

### Key Dependencies

- **React Router**: Navigation between pages
- **XLSX (SheetJS)**: Excel file generation
- **localStorage**: Client-side persistence
- **FormEditGuard**: Prevents accidental navigation with unsaved changes
- **useFormChangeTracker**: Tracks form changes for navigation warnings

---

## Data Structure

### SampleFileData Interface

```typescript
interface SampleFileData {
  id: string;           // Unique identifier: "file-{timestamp}-{random}"
  name: string;         // User-defined name (1-30 characters)
  columns: string[];    // Array of column keys (e.g., ['firstName', 'mobile', 'email'])
  headers: string[];    // Array of display labels (e.g., ['First Name', 'Mobile', 'Email'])
  timestamp: number;    // Creation timestamp (Date.now())
}
```

### Example Data

```json
{
  "id": "file-1704067200000-abc123xyz",
  "name": "Basic Lead Import",
  "columns": ["firstName", "mobile", "email", "city"],
  "headers": ["First Name", "Mobile", "Email", "City"],
  "timestamp": 1704067200000
}
```

### Available Columns

The system supports 17 total columns:

**Required Columns (cannot be removed):**
- `firstName` → "First Name"
- `mobile` → "Mobile"

**Optional Columns:**
- `lastName` → "Last Name"
- `street` → "Street"
- `city` → "City"
- `state` → "State"
- `postalCode` → "Postal Code"
- `country` → "Country"
- `fax` → "Fax"
- `phone` → "Phone"
- `dob` → "DOB"
- `email` → "Email"
- `projectInterested` → "Project Interested"
- `visitTime` → "Visit Time"
- `visitDate` → "Visit Date"
- `numberOfVisitors` → "Number of Visitors"
- `industry` → "Industry"
- `whatsapp` → "WhatsApp"
- `secondaryEmail` → "Secondary Email"

---

## Storage Mechanism

### localStorage Structure

**Key**: `sampleFileFormats`

**Value**: JSON array of SampleFileData objects

```javascript
// Storage format
[
  {
    id: "file-1704067200000-abc123",
    name: "Basic Lead Import",
    columns: ["firstName", "mobile", "email"],
    headers: ["First Name", "Mobile", "Email"],
    timestamp: 1704067200000
  },
  {
    id: "file-1704067300000-def456",
    name: "Full Contact Details",
    columns: ["firstName", "mobile", "email", "phone", "address"],
    headers: ["First Name", "Mobile", "Email", "Phone", "Address"],
    timestamp: 1704067300000
  }
]
```

### Legacy Support

The system includes migration logic for legacy storage format:

- **Old Key**: `sampleFileFormat` (singular)
- **New Key**: `sampleFileFormats` (plural, array)
- **Migration**: Automatically converts single object to array format on first load

---

## UI Components & Pages

### Page 1: Create Sample File Format (`CreateSampleFilePage.tsx`)

**Route**: `/leads/import/create-sample`

**Components**:
- Header with title and back button
- Input field for format name (with validation)
- Available columns section (clickable buttons)
- Selected columns preview table
- Action buttons (Cancel, Create)

**Key Features**:
- Real-time validation feedback
- Form change detection (warns before navigation)
- Visual indicators for required vs optional columns
- Hover-to-remove functionality in preview table

### Page 2: Import Leads (`ImportLeadsPage.tsx`)

**Route**: `/leads/import`

**Components**:
- File upload section
- Default sample file download button
- "Create Your Own Same File Format" button
- Custom sample files grid display
- Download/Delete actions for each custom format

**Key Features**:
- Grid layout (responsive: 1 column mobile, 2 tablet, 3 desktop)
- Card-based display for each custom format
- Shows column count for each format
- Integrated with file upload workflow

---

## Validation Rules

### Format Name Validation

1. **Required**: Cannot be empty or whitespace only
2. **Length**: Minimum 1 character, maximum 30 characters
3. **Uniqueness**: Case-insensitive duplicate check
4. **Real-time**: Validation on input change
5. **Character Limit**: Input automatically truncated at 30 characters

### Column Selection Validation

1. **Minimum**: At least one column must be selected (always satisfied due to required columns)
2. **Required Columns**: `firstName` and `mobile` must always be included
3. **Valid Columns**: Only columns from the predefined list can be selected

### Form State Validation

1. **Create Button Disabled When**:
   - Format name is empty
   - Format name has validation errors
   - No columns selected (shouldn't happen due to required columns)
   - Edit mode is active (if implemented)

---

## Integration Points

### Navigation Integration

```typescript
// Routes configuration
{ 
  path: '/leads/import/create-sample', 
  element: <CreateSampleFilePage />, 
  navItemId: 'import-leads' 
}
```

### Import Leads Integration

1. **Custom formats loaded on page mount**
2. **Displayed in dedicated section** below default sample file
3. **Download functionality** generates Excel files on-demand
4. **Delete functionality** removes formats from storage

### Form Change Tracking

- Uses `FormEditGuard` component
- Tracks changes to column selection and format name
- Shows confirmation modal before navigation if unsaved changes exist

---

## Error Handling

### Validation Errors

1. **Empty Name**: Shows error message "File name is required"
2. **Too Long**: Shows error message "File name must be 30 characters or fewer"
3. **Duplicate Name**: Shows error message "A custom sample file with this name already exists"
4. **Invalid Data**: Gracefully handles corrupted localStorage data

### Storage Errors

1. **localStorage Full**: Would need server-side storage fallback (future enhancement)
2. **Invalid JSON**: Parsing errors are caught and ignored, defaults to empty array
3. **Legacy Migration**: Handles both old and new storage formats

### User Feedback

- **Success Messages**: 
  - "Created" - Format created successfully
  - "Deleted" - Format deleted successfully
  
- **Error Messages**: 
  - Validation errors displayed inline
  - Alert modals for critical errors

---

## Excel File Generation

### Process

1. **Map Columns to Headers**: Convert column keys to display labels
2. **Create Worksheet**: Use XLSX.utils.aoa_to_sheet() with headers array
3. **Create Workbook**: Use XLSX.utils.book_new()
4. **Append Sheet**: Add worksheet to workbook with name "Leads"
5. **Generate Buffer**: Convert to Excel binary format
6. **Create Blob**: Create downloadable blob
7. **Trigger Download**: Create temporary anchor element and click

### File Naming

- Format: `{sanitized_name}_sample.xlsx`
- Sanitization: Remove special characters, replace with underscores
- Example: "Basic Lead Import" → "Basic_Lead_Import_sample.xlsx"

---

## Future Enhancements

### Potential Improvements

1. **Edit Functionality**
   - Currently edit mode is detected but not fully implemented
   - Could allow renaming and column modification of existing formats

2. **Server-Side Storage**
   - Move from localStorage to backend API
   - Enable sharing formats across users/teams
   - Add version control

3. **Format Templates**
   - Pre-defined templates (e.g., "Minimal", "Full Contact", "Address Focused")
   - Quick start options

4. **Import/Export Formats**
   - Export format definitions as JSON
   - Import format definitions from JSON
   - Share formats via URL or file

5. **Column Ordering**
   - Allow drag-and-drop to reorder columns
   - Save preferred column order

6. **Format Validation**
   - Validate uploaded files against custom formats
   - Show which columns are missing/extra

7. **Usage Statistics**
   - Track which formats are used most
   - Show last used date

8. **Format Categories/Tags**
   - Organize formats by category
   - Add tags for better searchability

---

## Technical Notes

### Browser Compatibility

- **localStorage**: Supported in all modern browsers
- **XLSX Library**: Works in all browsers that support ArrayBuffer
- **File Download**: Uses standard anchor element download attribute

### Performance Considerations

- **localStorage Limit**: Typically 5-10MB, should be sufficient for many formats
- **File Generation**: Client-side, no server load
- **Large Column Lists**: Current 17 columns is manageable, but virtual scrolling could be added if expanded

### Security Considerations

- **Input Sanitization**: Format names are validated but not sanitized for XSS (stored in localStorage, not rendered as HTML)
- **File Generation**: Uses trusted XLSX library
- **No Server Requests**: All operations are client-side, reducing attack surface

---

## Testing Checklist

### Functional Testing

- [ ] Create custom format with valid name
- [ ] Create custom format with duplicate name (should fail)
- [ ] Create custom format with empty name (should fail)
- [ ] Create custom format with name > 30 characters (should truncate/fail)
- [ ] Select/deselect optional columns
- [ ] Attempt to remove required columns (should be disabled)
- [ ] Download custom sample file
- [ ] Delete custom sample file with confirmation
- [ ] Cancel delete operation
- [ ] Navigate away with unsaved changes (should show warning)
- [ ] Save changes before navigation
- [ ] Load existing formats from localStorage
- [ ] Handle corrupted localStorage data gracefully
- [ ] Migrate legacy format to new format

### UI/UX Testing

- [ ] Responsive design on mobile/tablet/desktop
- [ ] Column buttons are clickable and show selected state
- [ ] Preview table displays correctly
- [ ] Hover-to-remove works in preview table
- [ ] Error messages display correctly
- [ ] Success messages display correctly
- [ ] Loading states (if any) work correctly
- [ ] Form validation provides clear feedback

---

## Conclusion

The Custom File Sample feature provides a flexible, user-friendly way to create personalized Excel import templates. It's fully client-side, requires no backend changes, and integrates seamlessly with the existing import workflow. The implementation is robust with proper validation, error handling, and user feedback mechanisms.

---

**Document Version**: 1.0  
**Last Updated**: 2024  
**Maintained By**: Development Team

