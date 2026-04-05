import os

def deduplicate_blocks(lines, min_lines=5):
    i = 0
    to_remove = set()
    # Normalize lines for comparison (strip whitespace for matching but keep original for writing)
    norm_lines = [line.strip() for line in lines]
    
    while i < len(lines) - min_lines:
        if i in to_remove:
            i += 1
            continue
            
        # Only start a block match on a non-empty line
        if not norm_lines[i]:
            i += 1
            continue
            
        # Try to find a block of at least min_lines
        block_norm = norm_lines[i:i+min_lines]
        
        # Search for this block later in the file
        for j in range(i + 1, len(lines) - min_lines + 1):
            if j in to_remove:
                continue
            
            if norm_lines[j:j+min_lines] == block_norm:
                # Found a potential duplicate block starting at j.
                # Expand the match as far as possible
                k = 0
                match_indices = []
                while i + k < len(lines) and j + k < len(lines) and norm_lines[i+k] == norm_lines[j+k]:
                    # Also check that the actual content (with whitespace) is mostly similar
                    # or just rely on stripped lines for these corrupted merges.
                    match_indices.append(j+k)
                    k += 1
                
                # If the block is long enough, mark for removal
                if k >= min_lines:
                    for idx in match_indices:
                        to_remove.add(idx)
                    # Skip ahead past the matched block in the inner loop? 
                    # No, just let it continue searching or break.
        i += 1
        
    results = [lines[idx] for idx in range(len(lines)) if idx not in to_remove]
    return results, len(to_remove) > 0

def process_file(filepath):
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            lines = f.readlines()
        
        if len(lines) < 10: return False
        
        new_lines, modified = deduplicate_blocks(lines, min_lines=10)
        
        if modified:
            with open(filepath, 'w', encoding='utf-8') as f:
                f.writelines(new_lines)
            return True
    except Exception as e:
        print(f"Error processing {filepath}: {e}")
    return False

root_dir = r"c:\Users\user\Documents\fp\Maxpine_CRM\client\src"

modified_count = 0
for root, dirs, files in os.walk(root_dir):
    for name in files:
        if name.endswith(('.ts', '.tsx', '.js', '.jsx')):
            filepath = os.path.join(root, name)
            if process_file(filepath):
                modified_count += 1

print(f"Deduplicated blocks in {modified_count} files.")
